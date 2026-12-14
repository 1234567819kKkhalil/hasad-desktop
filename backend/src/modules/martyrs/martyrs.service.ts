import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MartyrsRepository, LIST_INCLUDE, type FamilyMemberRow } from './martyrs.repository.js';
import { AuditService } from '../audit/audit.service.js';
import { ExportService, type ExportColumn, type ExportFormat, type Lang, type Report } from '../export/export.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { nameOrIdFilter, normalizeArabic } from '../../common/utils/arabic.js';
import { ageInYears, dateRange, fmtDate, toDate } from '../../common/utils/dates.js';
import { label } from '../../common/i18n/labels.js';
import type { ChildDto, MartyrListQuery, SaveMartyrDto, WifeDto } from './martyrs.dto.js';
import { wifeStatusData } from './martyrs.dto.js';

export interface FamilyMember {
  type: 'WIFE' | 'CHILD' | 'GUARDIAN';
  id: string | null;
  name: string;
  relation: string;
  relationKey: string;
  nationalId?: string | null;
}

export interface Completeness {
  percent: number;
  missing: { kind: string; ownerId?: string; ownerName?: string }[];
}

type Family = NonNullable<Awaited<ReturnType<MartyrsRepository['findFamily']>>> & {
  wives: { id: string; fullName: string; nationalId: string | null }[];
  children: { id: string; fullName: string; nationalId: string | null; birthDate: Date | null; gender: string }[];
  documents: { id: string; kind: string; ownerId: string | null }[];
};

const MARTYR_FIELDS = [
  'fullName', 'nationalId', 'maritalStatus', 'classification', 'address', 'notes',
  'guardianName', 'guardianRelation', 'guardianNationalId', 'guardianPhone', 'guardianAltPhone',
  'palpayWallet', 'bankName', 'bankAccount', 'jawwalPay',
  'personStatus', 'incomeSource', 'employer', 'rank', 'housingType', 'housingOwnership',
] as const;

@Injectable()
export class MartyrsService {
  constructor(
    private readonly repo: MartyrsRepository,
    private readonly audit: AuditService,
    private readonly exporter: ExportService,
  ) {}

  // ───────── قراءة ─────────

  buildWhere(q: MartyrListQuery): Record<string, unknown> {
    const where: Record<string, unknown> = {};
    const search = nameOrIdFilter(q.q);
    if (search) Object.assign(where, search);
    if (q.classification) where.classification = q.classification;
    if (q.maritalStatus) where.maritalStatus = q.maritalStatus;
    const created = dateRange(q.from, q.to);
    if (created) where.createdAt = created;
    const md = dateRange(q.martyrdomFrom, q.martyrdomTo);
    if (md) where.martyrdomDate = md;
    if (q.hasChildren === 'true') where.children = { some: { deletedAt: null } };
    if (q.hasChildren === 'false') where.children = { none: { deletedAt: null } };
    // فلترة مفصّلة
    if (q.personStatus) where.personStatus = q.personStatus;
    if (q.incomeSource) where.incomeSource = q.incomeSource;
    if (q.housingType) where.housingType = q.housingType;
    if (q.housingOwnership) where.housingOwnership = q.housingOwnership;
    if (q.employer?.trim()) where.employer = { contains: q.employer.trim(), mode: 'insensitive' };
    if (q.address?.trim()) where.address = { contains: q.address.trim(), mode: 'insensitive' };
    if (q.hasGuardian === 'true') where.guardianName = { not: null };
    if (q.hasGuardian === 'false') where.guardianName = null;
    const and: Record<string, unknown>[] = [];
    if (q.hasWallet === 'true') and.push({ OR: [{ palpayWallet: { not: null } }, { jawwalPay: { not: null } }, { bankAccount: { not: null } }] });
    if (q.hasWallet === 'false') Object.assign(where, { palpayWallet: null, jawwalPay: null, bankAccount: null });
    if (q.hasPhoto === 'true') and.push({ documents: { some: { kind: 'PHOTO', deletedAt: null } } });
    if (q.hasPhoto === 'false') and.push({ documents: { none: { kind: 'PHOTO', deletedAt: null } } });
    if (q.hasWives === 'true') and.push({ wives: { some: { deletedAt: null } } });
    if (q.hasWives === 'false') and.push({ wives: { none: { deletedAt: null } } });
    if (and.length) where.AND = and;
    return where;
  }

  private orderBy(q: MartyrListQuery) {
    return { [q.sort ?? 'createdAt']: q.order ?? (q.sort === 'fullName' ? 'asc' : 'desc') };
  }

  async list(q: MartyrListQuery) {
    const res = await this.repo.findPaged({
      where: this.buildWhere(q),
      include: {
        ...LIST_INCLUDE,
        documents: { where: { deletedAt: null }, select: { kind: true, ownerId: true } },
        children: { where: { deletedAt: null }, select: { id: true, fullName: true } },
      },
      orderBy: this.orderBy(q),
      page: q.page,
      pageSize: q.pageSize,
      onlyDeleted: q.deleted === 'true',
    });
    return {
      ...res,
      items: res.items.map((m) => {
        const row = m as typeof m & { documents: Family['documents']; children: Family['children'] };
        const { documents, children, ...rest } = row;
        return { ...rest, completeness: this.completeness({ ...row, documents, children } as never).percent };
      }),
    };
  }

  async getFamily(id: string, withDeleted = false): Promise<Family> {
    const f = await this.repo.findFamily(id, withDeleted);
    if (!f) throw new NotFoundException('errors.notFound');
    return f as unknown as Family;
  }

  async getFile(id: string) {
    const family = await this.getFamily(id);
    const history = await this.audit.history(id);
    return {
      ...family,
      orphansCount: family.children.length,
      completeness: this.completeness(family),
      history,
    };
  }

  async exists(id: string): Promise<boolean> {
    return !!(await this.repo.findById(id));
  }

  async getBasic(id: string) {
    const m = await this.repo.findById(id);
    if (!m) throw new NotFoundException('errors.notFound');
    return m;
  }

  /** نسبة اكتمال الأوراق الثبوتية */
  completeness(f: { guardianName: string | null; documents: { kind: string; ownerId: string | null }[]; children: { id: string; fullName: string }[] }): Completeness {
    const has = (kind: string, ownerId?: string) =>
      f.documents.some((d) => d.kind === kind && (!ownerId || d.ownerId === ownerId));
    const required: { kind: string; ownerId?: string; ownerName?: string }[] = [
      { kind: 'DEATH_CERT' },
      { kind: 'MARTYR_ID' },
    ];
    if (f.guardianName) required.push({ kind: 'GUARDIAN_ID' });
    for (const c of f.children) required.push({ kind: 'BIRTH_CERT', ownerId: c.id, ownerName: c.fullName });
    const missing = required.filter((r) => !has(r.kind, r.ownerId));
    const percent = Math.round(((required.length - missing.length) / required.length) * 100);
    return { percent, missing };
  }

  /** أفراد الأسرة اللي ممكن يستلموا استفادة */
  async members(id: string, lang: Lang = 'ar'): Promise<FamilyMember[]> {
    const f = await this.getFamily(id);
    const out: FamilyMember[] = [];
    for (const w of f.wives)
      out.push({ type: 'WIFE', id: w.id, name: w.fullName, relation: label('relation', 'WIFE', lang), relationKey: 'WIFE', nationalId: w.nationalId });
    for (const c of f.children) {
      const key = c.gender === 'FEMALE' ? 'DAUGHTER' : 'SON';
      out.push({ type: 'CHILD', id: c.id, name: c.fullName, relation: label('relation', key, lang), relationKey: key, nationalId: c.nationalId });
    }
    if (f.guardianName)
      out.push({
        type: 'GUARDIAN', id: null, name: f.guardianName,
        relation: f.guardianRelation || label('relation', 'GUARDIAN', lang), relationKey: 'GUARDIAN',
        nationalId: f.guardianNationalId,
      });
    return out;
  }

  // ───────── كتابة ─────────

  private martyrData(dto: SaveMartyrDto): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    for (const k of MARTYR_FIELDS) {
      const v = dto[k];
      if (v !== undefined) data[k] = typeof v === 'string' ? v.trim() || null : v;
    }
    data.fullName = dto.fullName.trim();
    data.nameNorm = normalizeArabic(dto.fullName);
    data.nationalId = dto.nationalId.trim();
    data.maritalStatus = dto.maritalStatus;
    data.classification = dto.classification;
    if (dto.birthDate !== undefined) data.birthDate = toDate(dto.birthDate);
    if (dto.martyrdomDate !== undefined) data.martyrdomDate = toDate(dto.martyrdomDate);
    return data;
  }

  private wifeRow(w: WifeDto): FamilyMemberRow {
    return {
      ...(w.id ? { id: w.id } : {}),
      fullName: w.fullName.trim(),
      nameNorm: normalizeArabic(w.fullName),
      nationalId: w.nationalId || null,
      birthDate: toDate(w.birthDate),
      phone: w.phone || null,
      walletNumber: w.walletNumber || null,
      ...wifeStatusData(w),
      notes: w.notes || null,
    };
  }

  private childRow(c: ChildDto, wifeIds: Set<string>): FamilyMemberRow {
    return {
      ...(c.id ? { id: c.id } : {}),
      fullName: c.fullName.trim(),
      nameNorm: normalizeArabic(c.fullName),
      nationalId: c.nationalId || null,
      birthDate: toDate(c.birthDate),
      gender: c.gender,
      motherId: c.motherId && wifeIds.has(c.motherId) ? c.motherId : null,
      notes: c.notes || null,
    };
  }

  /** أبناء الأم المختارة لازم يكون id الزوجة موجود قبل ما ننشئهم: بنولد UUID للزوجات الجداد */
  private prepareMembers(dto: SaveMartyrDto) {
    const wives = (dto.wives ?? []).map((w) => ({ ...w, id: w.id ?? crypto.randomUUID() }));
    const wifeIds = new Set(wives.map((w) => w.id));
    return {
      wives: wives.map((w) => this.wifeRow(w)),
      children: (dto.children ?? []).map((c) => this.childRow(c, wifeIds)),
    };
  }

  async create(dto: SaveMartyrDto, meta: RequestMeta) {
    if (dto.id) {
      const existing = await this.repo.findFamily(dto.id, true);
      if (existing) return existing; // نفس الطلب انبعث مرتين من طابور المزامنة
    }
    if (await this.repo.findByNationalId(dto.nationalId.trim()))
      throw new ConflictException('errors.duplicateNationalId');
    const { wives, children } = this.prepareMembers(dto);
    const data = { ...this.martyrData(dto), createdById: meta.user.id, enteredBy: meta.user.code ?? null, ...(dto.id ? { id: dto.id } : {}) };
    const family = await this.repo.createFamily(data, wives, children);
    await this.audit.log(meta, 'CREATE', 'martyr', family.id, null, family, family.fullName);
    return family;
  }

  async update(id: string, dto: SaveMartyrDto, meta: RequestMeta) {
    const before = await this.getFamily(id);
    if (await this.repo.findByNationalId(dto.nationalId.trim(), id))
      throw new ConflictException('errors.duplicateNationalId');

    // تعارض: التعديل جاي من جهاز كان بدون نت، والسجل تعدّل بعده على السيرفر → الأحدث يكسب
    const client = toDate(dto.clientUpdatedAt);
    if (client && before.updatedAt > client) {
      await this.audit.log(meta, 'CONFLICT', 'martyr', id, before, dto, `${before.fullName}: تم الاحتفاظ بالنسخة الأحدث`);
      return { ...before, conflict: true };
    }

    const members = this.prepareMembers(dto);
    const after = await this.repo.updateFamily(
      id,
      this.martyrData(dto),
      dto.wives ? members.wives : undefined,
      dto.children ? members.children : undefined,
    );
    await this.audit.log(meta, 'UPDATE', 'martyr', id, before, after, after.fullName);
    return after;
  }

  async remove(id: string, meta: RequestMeta) {
    const before = await this.getFamily(id);
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'martyr', id, before, null, before.fullName);
    return { ok: true };
  }

  async restore(id: string, meta: RequestMeta) {
    const m = await this.repo.findById(id, undefined, true);
    if (!m) throw new NotFoundException('errors.notFound');
    if (await this.repo.findOne({ nationalId: m.nationalId, id: { not: id } }))
      throw new ConflictException('errors.duplicateNationalId');
    const after = await this.repo.restore(id);
    await this.audit.log(meta, 'RESTORE', 'martyr', id, null, after, after.fullName);
    return after;
  }

  /** فحص رقم هوية قبل الحفظ (للتنبيه على التكرار في الواجهة) */
  async checkNationalId(nationalId: string, excludeMartyrId?: string) {
    const martyr = await this.repo.findByNationalId(nationalId, excludeMartyrId);
    const [wife, child] = await this.repo.findMemberByNationalId(nationalId, excludeMartyrId);
    return {
      martyr: martyr ? { id: martyr.id, fullName: martyr.fullName, deleted: !!martyr.deletedAt } : null,
      wife: wife ? { id: wife.id, fullName: wife.fullName, martyrId: wife.martyrId, martyrName: wife.martyr.fullName } : null,
      child: child ? { id: child.id, fullName: child.fullName, martyrId: child.martyrId, martyrName: child.martyr.fullName } : null,
    };
  }

  // ───────── الأيتام (يُستخدم من OrphansService) ─────────

  countOrphans() {
    return this.repo.countOrphans();
  }

  // ───────── تصدير وتقارير ─────────

  async export(q: MartyrListQuery, format: ExportFormat, meta: RequestMeta) {
    const lang = meta.lang;
    const rows = await this.repo.findForExport(this.buildWhere(q), this.orderBy(q));
    const columns: ExportColumn[] = [
      { key: 'fileNumber', ar: 'رقم الملف', en: 'File #', width: 10 },
      { key: 'fullName', ar: 'اسم الشهيد', en: 'Martyr name', width: 28 },
      { key: 'nationalId', ar: 'رقم الهوية', en: 'National ID', width: 14 },
      { key: 'martyrdomDate', ar: 'تاريخ الاستشهاد', en: 'Martyrdom date', width: 14 },
      { key: 'maritalStatus', ar: 'الحالة الاجتماعية', en: 'Marital status', width: 12 },
      { key: 'classification', ar: 'التصنيف', en: 'Classification', width: 10 },
      { key: 'wives', ar: 'الزوجات', en: 'Wives', width: 26 },
      { key: 'orphans', ar: 'عدد الأيتام', en: 'Orphans', width: 10 },
      { key: 'guardianName', ar: 'الوكيل', en: 'Guardian', width: 22 },
      { key: 'guardianPhone', ar: 'جوال الوكيل', en: 'Guardian phone', width: 14 },
      { key: 'payment', ar: 'طرق الدفع', en: 'Payment', width: 26 },
    ];
    const data = rows.map((r) => {
      const m = r as typeof r & { wives: { fullName: string }[]; _count: { children: number } };
      return {
        fileNumber: m.fileNumber,
        fullName: m.fullName,
        nationalId: m.nationalId,
        martyrdomDate: fmtDate(m.martyrdomDate),
        maritalStatus: label('marital', m.maritalStatus, lang),
        classification: label('classification', m.classification, lang),
        wives: m.wives.map((w) => w.fullName).join('، '),
        orphans: m._count.children,
        guardianName: m.guardianName ?? '',
        guardianPhone: [m.guardianPhone, m.guardianAltPhone].filter(Boolean).join(' / '),
        payment: [
          m.palpayWallet && `PalPay: ${m.palpayWallet}`,
          m.jawwalPay && `Jawwal Pay: ${m.jawwalPay}`,
          m.bankAccount && `${m.bankName ?? (lang === 'ar' ? 'بنك' : 'Bank')}: ${m.bankAccount}`,
        ].filter(Boolean).join(' | '),
      };
    });
    await this.audit.log(meta, 'EXPORT', 'martyr', null, null, { format, filters: q, count: data.length }, `تصدير ${data.length} شهيد`);
    return this.exporter.table(format, lang === 'ar' ? 'سجل الشهداء' : 'Martyrs register', columns, data, lang);
  }

  /** تقرير ملف الأسرة الكامل */
  async familyReport(id: string, format: 'pdf' | 'doc', meta: RequestMeta, benefits: { date: string; type: string; recipient: string; amount: string; donor: string }[]) {
    const lang = meta.lang;
    const f = await this.getFamily(id);
    const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
    const comp = this.completeness(f);
    const m = f as typeof f & { personStatus?: string; incomeSource?: string; employer?: string; rank?: string; housingType?: string; housingOwnership?: string };
    type WifeRow = { fullName: string; nationalId: string | null; phone: string | null; walletNumber: string | null; status?: string; remarriedAt?: Date | null; deathDate?: Date | null };
    const wifeStatus = (w: WifeRow) => {
      const s = label('wifeStatus', w.status ?? 'WIDOW', lang);
      const d = w.status === 'REMARRIED' ? w.remarriedAt : w.status === 'DECEASED' ? w.deathDate : null;
      return d ? `${s} (${fmtDate(d)})` : s;
    };
    const report: Report = {
      title: `${t('ملف أسرة الشهيد', 'Martyr family file')}: ${f.fullName}`,
      subtitle: `${t('رقم الملف', 'File #')} ${f.fileNumber} · ${t('اكتمال الأوراق', 'Documents')}: ${comp.percent}%`,
      blocks: [
        { type: 'h2', text: t('بيانات الشهيد', 'Martyr details') },
        { type: 'fields', items: [
          [t('الاسم', 'Name'), f.fullName],
          [t('رقم الهوية', 'National ID'), f.nationalId],
          [t('تاريخ الميلاد', 'Birth date'), fmtDate(f.birthDate)],
          [t('تاريخ الاستشهاد', 'Martyrdom date'), fmtDate(f.martyrdomDate)],
          [t('الحالة', 'Status'), label('personStatus', m.personStatus, lang)],
          [t('الحالة الاجتماعية', 'Marital status'), label('marital', f.maritalStatus, lang)],
          [t('التصنيف', 'Classification'), label('classification', f.classification, lang)],
          [t('العنوان', 'Address'), f.address],
          [t('مصدر الدخل', 'Income source'), label('income', m.incomeSource, lang)],
          [t('جهة العمل', 'Employer'), m.employer],
          [t('الرتبة', 'Rank'), m.rank],
          [t('السكن', 'Housing'), [label('housingType', m.housingType, lang), label('housingOwnership', m.housingOwnership, lang)].filter(Boolean).join(' · ')],
        ] },
        { type: 'h2', text: t('الوكيل وطرق الدفع', 'Guardian & payment') },
        { type: 'fields', items: [
          [t('اسم الوكيل', 'Guardian'), f.guardianName],
          [t('صلة القرابة', 'Relation'), f.guardianRelation],
          [t('هوية الوكيل', 'Guardian ID'), f.guardianNationalId],
          [t('جوال الوكيل', 'Phone'), f.guardianPhone],
          [t('جوال بديل', 'Alt. phone'), f.guardianAltPhone],
          ['PalPay', f.palpayWallet],
          ['Jawwal Pay', f.jawwalPay],
          [t('البنك', 'Bank'), [f.bankName, f.bankAccount].filter(Boolean).join(' - ')],
        ] },
        { type: 'h2', text: `${t('الزوجات', 'Wives')} (${f.wives.length})` },
        { type: 'table',
          headers: [t('الاسم', 'Name'), t('الهوية', 'ID'), t('الحالة', 'Status'), t('الجوال', 'Phone'), t('المحفظة', 'Wallet')],
          rows: (f.wives as unknown as WifeRow[]).map((w) => [w.fullName, w.nationalId, wifeStatus(w), w.phone, w.walletNumber]) },
        { type: 'h2', text: `${t('الأبناء (الأيتام)', 'Children (orphans)')} (${f.children.length})` },
        { type: 'table',
          headers: [t('الاسم', 'Name'), t('الهوية', 'ID'), t('تاريخ الميلاد', 'Birth'), t('العمر', 'Age'), t('الجنس', 'Gender')],
          rows: f.children.map((c) => [c.fullName, c.nationalId, fmtDate(c.birthDate), ageInYears(c.birthDate) ?? '', label('gender', c.gender, lang)]) },
        { type: 'h2', text: `${t('الاستفادات', 'Benefits')} (${benefits.length})` },
        { type: 'table',
          headers: [t('التاريخ', 'Date'), t('النوع', 'Type'), t('المستلم', 'Recipient'), t('القيمة/الكمية', 'Amount/Qty'), t('المصدر', 'Source')],
          rows: benefits.map((b) => [b.date, b.type, b.recipient, b.amount, b.donor]) },
        { type: 'h2', text: t('الأوراق الثبوتية الناقصة', 'Missing documents') },
        { type: 'text', text: comp.missing.map((x) => label('doc', x.kind, lang) + (x.ownerName ? ` (${x.ownerName})` : '')).join(' · ') || t('مكتملة ✔', 'Complete ✔') },
        ...(f.notes ? [{ type: 'h2' as const, text: t('ملاحظات', 'Notes') }, { type: 'text' as const, text: f.notes }] : []),
      ],
    };
    await this.audit.log(meta, 'EXPORT', 'martyr', id, null, { format }, `تقرير ملف ${f.fullName}`);
    return this.exporter.render(format, report, lang, `${t('ملف', 'file')}-${f.fullName}-${f.fileNumber}`);
  }
}
