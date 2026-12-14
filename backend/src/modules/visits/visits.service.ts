import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { VisitsRepository } from './visits.repository.js';
import { MartyrsService } from '../martyrs/martyrs.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ExportService, type ExportFormat } from '../export/export.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { normalizeArabic } from '../../common/utils/arabic.js';
import { dateRange, fmtDate, toDate } from '../../common/utils/dates.js';
import { label } from '../../common/i18n/labels.js';
import type { SaveVisitDto, VisitListQuery } from './visits.dto.js';

const today = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

@Injectable()
export class VisitsService {
  constructor(
    private readonly repo: VisitsRepository,
    private readonly martyrs: MartyrsService,
    private readonly audit: AuditService,
    private readonly exporter: ExportService,
  ) {}

  private where(q: VisitListQuery) {
    const where: Record<string, unknown> = { martyr: { deletedAt: null } };
    if (q.martyrId) where.martyrId = q.martyrId;
    if (q.status) where.status = q.status;
    if (q.classification) where.martyr = { deletedAt: null, classification: q.classification };
    if (q.purpose?.trim()) where.purpose = { contains: q.purpose.trim(), mode: 'insensitive' };
    if (q.visitors?.trim()) where.visitors = { contains: q.visitors.trim(), mode: 'insensitive' };
    const range = dateRange(q.from, q.to);
    const t = today();
    if (range) where.visitDate = range;
    else if (q.when === 'today') where.visitDate = t;
    else if (q.when === 'upcoming') where.visitDate = { gte: t };
    else if (q.when === 'past') where.visitDate = { lt: t };
    if (q.when === 'overdue') Object.assign(where, { visitDate: { lt: t }, status: 'PLANNED' });
    if (q.q?.trim()) {
      const term = q.q.trim();
      where.OR = [
        { martyr: { nameNorm: { contains: normalizeArabic(term) } } },
        ...(/^\d+$/.test(term) ? [{ martyr: { nationalId: { startsWith: term } } }] : []),
        { visitors: { contains: term, mode: 'insensitive' } },
        { purpose: { contains: term, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  list(q: VisitListQuery) {
    return this.repo.findPaged({
      where: this.where(q),
      include: VisitsRepository.INCLUDE,
      orderBy: [{ visitDate: q.when === 'past' ? 'desc' : 'asc' }, { visitTime: 'asc' }],
      page: q.page,
      pageSize: q.pageSize,
      onlyDeleted: q.deleted === 'true',
    });
  }

  async summary() {
    const t = today();
    const [byStatus, todayCount, overdue, upcoming] = await Promise.all([
      this.repo.groupByStatus(),
      this.repo.count({ martyr: { deletedAt: null }, visitDate: t, status: 'PLANNED' }),
      this.repo.count({ martyr: { deletedAt: null }, visitDate: { lt: t }, status: 'PLANNED' }),
      this.repo.count({ martyr: { deletedAt: null }, visitDate: { gte: t }, status: 'PLANNED' }),
    ]);
    const s = Object.fromEntries(byStatus.map((x) => [x.status, x._count._all]));
    return { planned: s.PLANNED ?? 0, done: s.DONE ?? 0, cancelled: s.CANCELLED ?? 0, today: todayCount, overdue, upcoming };
  }

  /** إضافة أو تعديل زيارة (نفس الطلب، بالـ id) */
  async save(dto: SaveVisitDto, meta: RequestMeta) {
    await this.martyrs.getBasic(dto.martyrId);
    const data = {
      martyrId: dto.martyrId,
      visitDate: toDate(dto.visitDate)!,
      visitTime: dto.visitTime || null,
      purpose: dto.purpose?.trim() || null,
      visitors: dto.visitors?.trim() || null,
      status: dto.status ?? 'PLANNED',
      outcome: dto.outcome?.trim() || null,
      notes: dto.notes?.trim() || null,
    };
    const existing = dto.id ? await this.repo.findById(dto.id, undefined, true) : null;
    if (existing) {
      if (existing.martyrId !== dto.martyrId) throw new BadRequestException('errors.validation');
      const client = toDate(dto.clientUpdatedAt);
      if (client && existing.updatedAt > client) {
        await this.audit.log(meta, 'CONFLICT', 'visit', existing.id, existing, dto, 'تم الاحتفاظ بالنسخة الأحدث');
        return { ...existing, conflict: true };
      }
      const after = await this.repo.update(existing.id, { ...data, deletedAt: null });
      await this.audit.log(meta, 'UPDATE', 'visit', existing.id, existing, after, `زيارة ${fmtDate(after.visitDate)}`);
      return after;
    }
    const created = await this.repo.create({ ...data, ...(dto.id ? { id: dto.id } : {}), createdById: meta.user?.id ?? null, enteredBy: meta.user?.code ?? null });
    await this.audit.log(meta, 'CREATE', 'visit', created.id, null, created, `زيارة ${fmtDate(created.visitDate)}`);
    return created;
  }

  async remove(id: string, meta: RequestMeta) {
    const v = await this.repo.findById(id);
    if (!v) throw new NotFoundException('errors.notFound');
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'visit', id, v, null, `زيارة ${fmtDate(v.visitDate)}`);
    return { ok: true };
  }

  async restore(id: string, meta: RequestMeta) {
    const v = await this.repo.restore(id);
    await this.audit.log(meta, 'RESTORE', 'visit', id, null, v, `زيارة ${fmtDate(v.visitDate)}`);
    return v;
  }

  async export(q: VisitListQuery, format: ExportFormat, meta: RequestMeta) {
    const lang = meta.lang;
    const rows = await this.repo.findAll({ where: this.where(q), include: VisitsRepository.INCLUDE, orderBy: [{ visitDate: 'asc' }, { visitTime: 'asc' }] });
    const data = rows.map((r) => {
      const v = r as typeof r & { martyr: { fullName: string; fileNumber: number; address: string | null; guardianName: string | null; guardianPhone: string | null } };
      return {
        date: fmtDate(v.visitDate),
        time: v.visitTime ?? '',
        martyr: v.martyr.fullName,
        fileNumber: v.martyr.fileNumber,
        address: v.martyr.address ?? '',
        contact: [v.martyr.guardianName, v.martyr.guardianPhone].filter(Boolean).join(' - '),
        purpose: v.purpose ?? '',
        visitors: v.visitors ?? '',
        status: label('visitStatus', v.status, lang),
        outcome: v.outcome ?? '',
      };
    });
    await this.audit.log(meta, 'EXPORT', 'visit', null, null, { format, count: data.length }, `تقرير ${data.length} زيارة`);
    return this.exporter.table(format, lang === 'ar' ? 'جدول زيارات أهالي الشهداء' : 'Family visits schedule', [
      { key: 'date', ar: 'التاريخ', en: 'Date', width: 12 },
      { key: 'time', ar: 'الوقت', en: 'Time', width: 8 },
      { key: 'martyr', ar: 'الشهيد', en: 'Martyr', width: 24 },
      { key: 'fileNumber', ar: 'رقم الملف', en: 'File #', width: 8 },
      { key: 'address', ar: 'العنوان', en: 'Address', width: 20 },
      { key: 'contact', ar: 'التواصل', en: 'Contact', width: 22 },
      { key: 'purpose', ar: 'سبب الزيارة', en: 'Purpose', width: 20 },
      { key: 'visitors', ar: 'الزوار', en: 'Visitors', width: 20 },
      { key: 'status', ar: 'الحالة', en: 'Status', width: 10 },
      { key: 'outcome', ar: 'نتيجة الزيارة', en: 'Outcome', width: 24 },
    ], data, lang);
  }
}
