import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BenefitsRepository } from './benefits.repository.js';
import { MartyrsService } from '../martyrs/martyrs.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ExportService, type ExportColumn, type ExportFormat } from '../export/export.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { normalizeArabic } from '../../common/utils/arabic.js';
import { dateRange, fmtDate, toDate } from '../../common/utils/dates.js';
import { label } from '../../common/i18n/labels.js';
import type { BenefitListQuery, BulkBenefitDto, SaveBenefitDto } from './benefits.dto.js';

type BenefitRow = Awaited<ReturnType<BenefitsRepository['findAll']>>[number] & {
  martyr: { fullName: string; nationalId: string; guardianPhone: string | null };
  benefitType: { name: string };
  donor: { name: string } | null;
};

@Injectable()
export class BenefitsService {
  constructor(
    private readonly repo: BenefitsRepository,
    private readonly martyrs: MartyrsService,
    private readonly lookups: LookupsService,
    private readonly audit: AuditService,
    private readonly exporter: ExportService,
  ) {}

  where(q: BenefitListQuery): Record<string, unknown> {
    const where: Record<string, unknown> = { martyr: { deletedAt: null } };
    if (q.martyrId) where.martyrId = q.martyrId;
    if (q.benefitTypeId) where.benefitTypeId = q.benefitTypeId;
    if (q.donorId) where.donorId = q.donorId;
    if (q.batchId) where.batchId = q.batchId;
    if (q.recipientType) where.recipientType = q.recipientType;
    // فلترة مفصّلة
    if (q.currency) where.currency = q.currency;
    if (q.minAmount !== undefined || q.maxAmount !== undefined)
      where.amount = { ...(q.minAmount !== undefined ? { gte: q.minAmount } : {}), ...(q.maxAmount !== undefined ? { lte: q.maxAmount } : {}) };
    if (q.kind === 'cash') where.benefitType = { isCash: true };
    if (q.kind === 'inkind') where.benefitType = { isCash: false };
    if (q.classification || q.personStatus)
      where.martyr = { ...((where.martyr as object) ?? {}), ...(q.classification ? { classification: q.classification } : {}), ...(q.personStatus ? { personStatus: q.personStatus } : {}) };
    const range = dateRange(q.from, q.to);
    if (range) where.date = range;
    if (q.q?.trim()) {
      const term = q.q.trim();
      const norm = normalizeArabic(term);
      where.OR = [
        { martyr: { nameNorm: { contains: norm } } },
        { recipientName: { contains: term, mode: 'insensitive' } },
        ...(/^\d+$/.test(term) ? [{ martyr: { nationalId: { startsWith: term } } }] : []),
      ];
    }
    return where;
  }

  list(q: BenefitListQuery) {
    return this.repo.findPaged({
      where: this.where(q),
      include: BenefitsRepository.INCLUDE,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      page: q.page,
      pageSize: q.pageSize,
      onlyDeleted: q.deleted === 'true',
    });
  }

  batches() {
    return this.repo.batches();
  }

  async get(id: string) {
    const b = await this.repo.findById(id, BenefitsRepository.INCLUDE);
    if (!b) throw new NotFoundException('errors.notFound');
    return b;
  }

  /** يتحقق إن المستلم من أفراد الأسرة ويعبّي الاسم وصلة القرابة تلقائياً */
  private async resolveRecipient(dto: SaveBenefitDto, meta: RequestMeta) {
    if (dto.recipientType === 'FAMILY') {
      const m = await this.martyrs.getBasic(dto.martyrId);
      return {
        recipientId: null,
        recipientName: `${meta.lang === 'ar' ? 'أسرة الشهيد' : 'Family of'} ${m.fullName}`,
        relation: label('relation', 'FAMILY', meta.lang),
      };
    }
    const members = await this.martyrs.members(dto.martyrId, meta.lang);
    const member = members.find((x) =>
      x.type === dto.recipientType && (dto.recipientType === 'GUARDIAN' || x.id === dto.recipientId),
    );
    if (!member) throw new BadRequestException('errors.invalidRecipient');
    return { recipientId: member.id, recipientName: member.name, relation: member.relation };
  }

  private async commonData(dto: Omit<SaveBenefitDto, 'martyrId' | 'recipientType'>) {
    const type = await this.lookups.getType(dto.benefitTypeId);
    if (type.isOther && !dto.otherTypeText?.trim()) throw new BadRequestException('errors.validation');
    return {
      benefitTypeId: dto.benefitTypeId,
      otherTypeText: type.isOther ? dto.otherTypeText?.trim() : null,
      amount: dto.amount ?? null,
      currency: dto.amount != null ? dto.currency ?? 'ILS' : null,
      quantity: dto.quantity ?? null,
      donorId: dto.donorId ?? null,
      date: toDate(dto.date),
      notes: dto.notes?.trim() || null,
    };
  }

  async create(dto: SaveBenefitDto, meta: RequestMeta) {
    if (dto.id) {
      const existing = await this.repo.findById(dto.id, BenefitsRepository.INCLUDE, true);
      if (existing) return existing;
    }
    const data = {
      ...(dto.id ? { id: dto.id } : {}),
      martyrId: dto.martyrId,
      recipientType: dto.recipientType,
      ...(await this.resolveRecipient(dto, meta)),
      ...(await this.commonData(dto)),
      createdById: meta.user.id,
      enteredBy: meta.user.code ?? null,
    };
    const b = await this.repo.create(data, BenefitsRepository.INCLUDE);
    await this.audit.log(meta, 'CREATE', 'benefit', b.id, null, b, `${b.recipientName}`);
    return b;
  }

  async update(id: string, dto: SaveBenefitDto, meta: RequestMeta) {
    const before = await this.get(id);
    const client = toDate(dto.clientUpdatedAt);
    if (client && before.updatedAt > client) {
      await this.audit.log(meta, 'CONFLICT', 'benefit', id, before, dto, 'تم الاحتفاظ بالنسخة الأحدث');
      return { ...before, conflict: true };
    }
    const after = await this.repo.update(id, {
      martyrId: dto.martyrId,
      recipientType: dto.recipientType,
      ...(await this.resolveRecipient(dto, meta)),
      ...(await this.commonData(dto)),
    }, BenefitsRepository.INCLUDE);
    await this.audit.log(meta, 'UPDATE', 'benefit', id, before, after, after.recipientName);
    return after;
  }

  /** توزيع جماعي على عدة أسر بدفعة وحدة */
  async bulk(dto: BulkBenefitDto, meta: RequestMeta) {
    const batchId = dto.batchId ?? crypto.randomUUID();
    if (dto.batchId && (await this.repo.count({ batchId: dto.batchId }, true)) > 0)
      return { batchId, count: await this.repo.count({ batchId }) };

    const common = await this.commonData(dto);
    const rows: Record<string, unknown>[] = [];
    for (const martyrId of [...new Set(dto.martyrIds)]) {
      const members = await this.martyrs.members(martyrId, meta.lang).catch(() => null);
      if (!members) continue;
      const guardian = members.find((m) => m.type === 'GUARDIAN');
      const wife = members.find((m) => m.type === 'WIFE');
      let pick = dto.recipientMode === 'GUARDIAN' ? guardian ?? wife : dto.recipientMode === 'WIFE' ? wife ?? guardian : undefined;
      let recipientType: string = pick?.type ?? 'FAMILY';
      if (!pick) {
        const m = await this.martyrs.getBasic(martyrId);
        pick = { type: 'GUARDIAN', id: null, name: `${meta.lang === 'ar' ? 'أسرة الشهيد' : 'Family of'} ${m.fullName}`, relation: label('relation', 'FAMILY', meta.lang), relationKey: 'FAMILY' };
        recipientType = 'FAMILY';
      }
      rows.push({
        martyrId,
        recipientType,
        recipientId: pick.id,
        recipientName: pick.name,
        relation: pick.relation,
        ...common,
        batchId,
        createdById: meta.user.id,
        enteredBy: meta.user.code ?? null,
      });
    }
    const res = await this.repo.createBatch(rows);
    await this.audit.log(meta, 'CREATE', 'benefit', batchId, null, { batchId, count: res.count, ...common }, `توزيع جماعي على ${res.count} أسرة`);
    return { batchId, count: res.count };
  }

  /** حذف دفعة توزيع جماعي كاملة (للأرشيف) */
  async removeBatch(batchId: string, meta: RequestMeta) {
    const res = await this.repo.softDeleteMany({ batchId, deletedAt: null });
    await this.audit.log(meta, 'DELETE', 'benefit', batchId, { batchId }, null, `حذف دفعة توزيع (${res.count} أسرة)`);
    return { ok: true, count: res.count };
  }

  async remove(id: string, meta: RequestMeta) {
    const b = await this.get(id);
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'benefit', id, b, null, b.recipientName);
    return { ok: true };
  }

  async restore(id: string, meta: RequestMeta) {
    const b = await this.repo.restore(id);
    await this.audit.log(meta, 'RESTORE', 'benefit', id, null, b, b.recipientName);
    return b;
  }

  // ───── تصدير وكشف توقيع ─────

  private rowOf(b: BenefitRow) {
    return {
      date: fmtDate(b.date),
      martyr: b.martyr.fullName,
      martyrId: b.martyr.nationalId,
      recipient: b.recipientName,
      relation: b.relation,
      type: b.otherTypeText || b.benefitType.name,
      amount: b.amount != null ? `${Number(b.amount)} ${b.currency ?? ''}`.trim() : b.quantity != null ? `× ${b.quantity}` : '',
      donor: b.donor?.name ?? '',
      phone: b.martyr.guardianPhone ?? '',
      notes: b.notes ?? '',
      signature: '',
    };
  }

  async export(q: BenefitListQuery, format: ExportFormat, meta: RequestMeta) {
    const lang = meta.lang;
    const rows = (await this.repo.findAll({
      where: this.where(q),
      include: BenefitsRepository.INCLUDE,
      orderBy: q.signature === 'true' ? [{ martyr: { fullName: 'asc' } }] : [{ date: 'desc' }],
    })) as BenefitRow[];
    const signature = q.signature === 'true';
    const columns: ExportColumn[] = signature
      ? [
          { key: 'martyr', ar: 'اسم الشهيد', en: 'Martyr', width: 24 },
          { key: 'recipient', ar: 'المستلم', en: 'Recipient', width: 22 },
          { key: 'relation', ar: 'الصلة', en: 'Relation', width: 10 },
          { key: 'type', ar: 'نوع الاستفادة', en: 'Type', width: 14 },
          { key: 'amount', ar: 'القيمة/الكمية', en: 'Amount/Qty', width: 12 },
          { key: 'phone', ar: 'الجوال', en: 'Phone', width: 13 },
          { key: 'signature', ar: 'التوقيع / البصمة', en: 'Signature', width: 22 },
        ]
      : [
          { key: 'date', ar: 'التاريخ', en: 'Date', width: 12 },
          { key: 'martyr', ar: 'اسم الشهيد', en: 'Martyr', width: 24 },
          { key: 'martyrId', ar: 'هوية الشهيد', en: 'Martyr ID', width: 13 },
          { key: 'recipient', ar: 'المستلم', en: 'Recipient', width: 22 },
          { key: 'relation', ar: 'صلة القرابة', en: 'Relation', width: 11 },
          { key: 'type', ar: 'نوع الاستفادة', en: 'Type', width: 14 },
          { key: 'amount', ar: 'القيمة/الكمية', en: 'Amount/Qty', width: 12 },
          { key: 'donor', ar: 'مصدر الاستفادة', en: 'Source', width: 18 },
          { key: 'notes', ar: 'ملاحظات', en: 'Notes', width: 22 },
        ];
    await this.audit.log(meta, 'EXPORT', 'benefit', q.batchId ?? null, null, { format, filters: q, count: rows.length }, signature ? 'كشف توقيع' : 'تصدير الاستفادات');
    const title = signature
      ? lang === 'ar' ? 'كشف توقيع استلام' : 'Receipt signature sheet'
      : lang === 'ar' ? 'سجل الاستفادات' : 'Benefits register';
    const first = rows[0];
    const subtitle = signature && first
      ? `${first.otherTypeText || first.benefitType.name}${first.donor ? ' · ' + first.donor.name : ''} · ${fmtDate(first.date)}`
      : undefined;
    return this.exporter.table(format, title, columns, rows.map((r) => this.rowOf(r)), lang, subtitle);
  }

  /** تقرير ملف الأسرة الكامل (بيانات + استفادات) */
  async familyReport(martyrId: string, format: 'pdf' | 'doc', meta: RequestMeta) {
    const rows = (await this.repo.findAll({
      where: { martyrId },
      include: BenefitsRepository.INCLUDE,
      orderBy: { date: 'desc' },
    })) as BenefitRow[];
    return this.martyrs.familyReport(martyrId, format, meta, rows.map((r) => this.rowOf(r)).map((r) => ({
      date: r.date, type: r.type, recipient: `${r.recipient} (${r.relation})`, amount: r.amount, donor: r.donor,
    })));
  }
}
