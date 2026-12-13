import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizeArabic } from '../../common/utils/arabic.js';
import { toDate } from '../../common/utils/dates.js';
import type { SaveOrphanDto } from './orphans.dto.js';
import { OrphansRepository } from './orphans.repository.js';
import { MartyrsService } from '../martyrs/martyrs.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ExportService, type ExportFormat } from '../export/export.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { nameOrIdFilter } from '../../common/utils/arabic.js';
import { ageInYears, fmtDate } from '../../common/utils/dates.js';
import { label } from '../../common/i18n/labels.js';
import type { MartyrListQuery } from '../martyrs/martyrs.dto.js';

export interface OrphanQuery {
  q?: string;
  gender?: 'MALE' | 'FEMALE';
  ageFrom?: string;
  ageTo?: string;
  martyrId?: string;
  hasId?: string;
  hasBirthCert?: string;
  hasPhoto?: string;
  martyrStatus?: string;
  motherStatus?: string;
  page?: number;
  pageSize?: number;
  format?: ExportFormat;
}

function yearsAgo(n: number): Date {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d;
}

@Injectable()
export class OrphansService {
  constructor(
    private readonly repo: OrphansRepository,
    private readonly martyrs: MartyrsService,
    private readonly audit: AuditService,
    private readonly exporter: ExportService,
  ) {}

  async summary() {
    const [total, families, byGender, adults] = await Promise.all([
      this.martyrs.countOrphans(),
      this.repo.countFamiliesWithOrphans(),
      this.repo.groupByGender(),
      this.repo.count({ martyr: { deletedAt: null }, birthDate: { lte: yearsAgo(18) } }),
    ]);
    const g = Object.fromEntries(byGender.map((x) => [x.gender, x._count._all]));
    return { total, families, male: g.MALE ?? 0, female: g.FEMALE ?? 0, adults };
  }

  /** قائمة الشهداء مع عدد الأيتام بجانب كل واحد */
  families(q: MartyrListQuery) {
    return this.martyrs.list({ ...q, hasChildren: 'true' } as MartyrListQuery);
  }

  /** تفاصيل أيتام شهيد معيّن مع أوراقهم */
  async family(martyrId: string) {
    const f = await this.martyrs.getFile(martyrId);
    return {
      martyr: { id: f.id, fullName: f.fullName, nationalId: f.nationalId, fileNumber: f.fileNumber, guardianName: f.guardianName, guardianPhone: f.guardianPhone },
      orphans: f.children.map((c) => ({
        ...c,
        age: ageInYears(c.birthDate),
        mother: (f.wives as { id: string; fullName: string }[]).find((w) => w.id === (c as { motherId?: string }).motherId)?.fullName ?? null,
        documents: f.documents.filter((d) => d.ownerId === c.id),
      })),
    };
  }

  /** إضافة أو تعديل يتيم (نفس الطلب، بالـ id) */
  async save(dto: SaveOrphanDto, meta: RequestMeta) {
    await this.martyrs.getBasic(dto.martyrId);
    const data = {
      fullName: dto.fullName.trim(),
      nameNorm: normalizeArabic(dto.fullName),
      nationalId: dto.nationalId || null,
      birthDate: toDate(dto.birthDate),
      gender: dto.gender,
      motherId: dto.motherId || null,
      notes: dto.notes || null,
    };
    const existing = dto.id ? await this.repo.findById(dto.id, undefined, true) : null;
    if (existing) {
      if (existing.martyrId !== dto.martyrId) throw new BadRequestException('errors.validation');
      const client = toDate(dto.clientUpdatedAt);
      if (client && existing.updatedAt > client) {
        await this.audit.log(meta, 'CONFLICT', 'orphan', existing.id, existing, dto, `${existing.fullName}: تم الاحتفاظ بالنسخة الأحدث`);
        return { ...existing, conflict: true };
      }
      const after = await this.repo.update(existing.id, { ...data, deletedAt: null });
      await this.audit.log(meta, 'UPDATE', 'orphan', existing.id, existing, after, after.fullName);
      return after;
    }
    const created = await this.repo.create({ ...data, martyrId: dto.martyrId, ...(dto.id ? { id: dto.id } : {}) });
    await this.audit.log(meta, 'CREATE', 'orphan', created.id, null, created, created.fullName);
    return created;
  }

  async remove(id: string, meta: RequestMeta) {
    const c = await this.repo.findById(id);
    if (!c) throw new NotFoundException('errors.notFound');
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'orphan', id, c, null, c.fullName);
    return { ok: true };
  }

  private async where(q: OrphanQuery) {
    const where: Record<string, unknown> = { martyr: { deletedAt: null } };
    const search = nameOrIdFilter(q.q);
    if (search) Object.assign(where, search);
    if (q.gender) where.gender = q.gender;
    if (q.martyrId) where.martyrId = q.martyrId;
    const birth: Record<string, Date> = {};
    if (q.ageFrom) birth.lte = yearsAgo(Number(q.ageFrom));
    if (q.ageTo) birth.gt = yearsAgo(Number(q.ageTo) + 1);
    if (Object.keys(birth).length) where.birthDate = birth;
    // فلترة مفصّلة
    if (q.hasId === 'true') where.nationalId = { not: null };
    if (q.hasId === 'false') where.nationalId = null;
    if (q.martyrStatus) where.martyr = { deletedAt: null, personStatus: q.martyrStatus };
    if (q.motherStatus) where.mother = { status: q.motherStatus };
    for (const [flag, kind] of [[q.hasBirthCert, 'BIRTH_CERT'], [q.hasPhoto, 'CHILD_PHOTO']] as const) {
      if (flag !== 'true' && flag !== 'false') continue;
      const ids = await this.repo.childIdsWithDocument(kind);
      const cond = flag === 'true' ? { id: { in: ids } } : { id: { notIn: ids } };
      where.AND = [...((where.AND as unknown[]) ?? []), cond];
    }
    return where;
  }

  async list(q: OrphanQuery) {
    const res = await this.repo.findPaged({
      where: await this.where(q),
      include: OrphansRepository.INCLUDE,
      orderBy: [{ martyr: { fullName: 'asc' } }, { birthDate: 'asc' }],
      page: q.page,
      pageSize: q.pageSize,
    });
    return { ...res, items: res.items.map((c) => ({ ...c, age: ageInYears(c.birthDate) })) };
  }

  /** تقرير الأيتام فقط */
  async export(q: OrphanQuery, format: ExportFormat, meta: RequestMeta) {
    const lang = meta.lang;
    const rows = await this.repo.findAll({
      where: await this.where(q),
      include: OrphansRepository.INCLUDE,
      orderBy: [{ martyr: { fullName: 'asc' } }, { birthDate: 'asc' }],
    });
    const data = rows.map((r) => {
      const c = r as typeof r & { martyr: { fullName: string; guardianName: string | null; guardianPhone: string | null }; mother: { fullName: string } | null };
      return {
        fullName: c.fullName,
        nationalId: c.nationalId ?? '',
        birthDate: fmtDate(c.birthDate),
        age: ageInYears(c.birthDate) ?? '',
        gender: label('gender', c.gender, lang),
        martyr: c.martyr.fullName,
        mother: c.mother?.fullName ?? '',
        guardian: [c.martyr.guardianName, c.martyr.guardianPhone].filter(Boolean).join(' - '),
      };
    });
    await this.audit.log(meta, 'EXPORT', 'orphan', null, null, { format, filters: q, count: data.length }, `تقرير ${data.length} يتيم`);
    return this.exporter.table(format, lang === 'ar' ? 'تقرير الأيتام' : 'Orphans report', [
      { key: 'fullName', ar: 'اسم اليتيم', en: 'Orphan name', width: 26 },
      { key: 'nationalId', ar: 'رقم الهوية', en: 'National ID', width: 14 },
      { key: 'birthDate', ar: 'تاريخ الميلاد', en: 'Birth date', width: 13 },
      { key: 'age', ar: 'العمر', en: 'Age', width: 7 },
      { key: 'gender', ar: 'الجنس', en: 'Gender', width: 8 },
      { key: 'martyr', ar: 'اسم الشهيد (الأب)', en: 'Martyr (father)', width: 26 },
      { key: 'mother', ar: 'الأم', en: 'Mother', width: 22 },
      { key: 'guardian', ar: 'الوكيل', en: 'Guardian', width: 26 },
    ], data, lang);
  }
}
