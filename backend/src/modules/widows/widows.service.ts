import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { WidowsRepository } from './widows.repository.js';
import { MartyrsService } from '../martyrs/martyrs.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ExportService, type ExportFormat } from '../export/export.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { normalizeArabic } from '../../common/utils/arabic.js';
import { fmtDate, toDate } from '../../common/utils/dates.js';
import { label } from '../../common/i18n/labels.js';
import type { SaveWidowDto, WidowListQuery } from './widows.dto.js';
import { wifeStatusData } from '../martyrs/martyrs.dto.js';

@Injectable()
export class WidowsService {
  constructor(
    private readonly repo: WidowsRepository,
    private readonly martyrs: MartyrsService,
    private readonly audit: AuditService,
    private readonly exporter: ExportService,
  ) {}

  private where(q: WidowListQuery) {
    const where: Record<string, unknown> = { martyr: { deletedAt: null } };
    // افتراضياً: الأرامل بس. وبتقدر تفلتر على الحالة (أرملة / تزوجت / متوفاة) أو تعرض الكل
    if (q.status) where.status = q.status;
    else if (q.includeRemarried !== 'true') where.status = 'WIDOW';
    if (q.hasPhone === 'true') where.phone = { not: null };
    if (q.hasPhone === 'false') where.phone = null;
    if (q.hasChildren === 'true') where.children = { some: { deletedAt: null } };
    if (q.hasChildren === 'false') where.children = { none: { deletedAt: null } };
    if (q.martyrId) where.martyrId = q.martyrId;
    if (q.hasWallet === 'true') where.walletNumber = { not: null };
    if (q.hasWallet === 'false') where.walletNumber = null;
    if (q.q?.trim()) {
      const term = q.q.trim();
      const norm = normalizeArabic(term);
      where.OR = [
        { nameNorm: { contains: norm } },
        { martyr: { nameNorm: { contains: norm } } },
        ...(/^\d+$/.test(term)
          ? [{ nationalId: { startsWith: term } }, { phone: { contains: term } }, { martyr: { nationalId: { startsWith: term } } }]
          : []),
      ];
    }
    return where;
  }

  async summary() {
    const [active, remarried, deceased, withWallet] = await Promise.all([
      this.repo.count({ martyr: { deletedAt: null }, status: 'WIDOW' }),
      this.repo.count({ martyr: { deletedAt: null }, status: 'REMARRIED' }),
      this.repo.count({ martyr: { deletedAt: null }, status: 'DECEASED' }),
      this.repo.count({ martyr: { deletedAt: null }, status: 'WIDOW', walletNumber: { not: null } }),
    ]);
    return { total: active, remarried, deceased, withWallet };
  }

  list(q: WidowListQuery) {
    return this.repo.findPaged({
      where: this.where(q),
      include: WidowsRepository.INCLUDE,
      orderBy: { createdAt: 'desc' },
      page: q.page,
      pageSize: q.pageSize,
    });
  }

  async get(id: string) {
    const w = await this.repo.findById(id, WidowsRepository.INCLUDE);
    if (!w) throw new NotFoundException('errors.notFound');
    return w;
  }

  /** إضافة أرملة: إذا كانت مسجّلة كزوجة بنحدّث بياناتها، وإلا بنضيفها لأسرة الشهيد */
  async save(dto: SaveWidowDto, meta: RequestMeta) {
    await this.martyrs.getBasic(dto.martyrId);
    const data = {
      fullName: dto.fullName.trim(),
      nameNorm: normalizeArabic(dto.fullName),
      nationalId: dto.nationalId || null,
      phone: dto.phone || null,
      walletNumber: dto.walletNumber || null,
      ...wifeStatusData(dto),
      notes: dto.notes || null,
      ...(dto.birthDate !== undefined ? { birthDate: toDate(dto.birthDate) } : {}),
    };
    const existing = dto.id ? await this.repo.findById(dto.id, undefined, true) : null;
    if (existing) {
      if (existing.martyrId !== dto.martyrId) throw new BadRequestException('errors.validation');
      const client = toDate(dto.clientUpdatedAt);
      if (client && existing.updatedAt > client) {
        await this.audit.log(meta, 'CONFLICT', 'widow', existing.id, existing, dto, `${existing.fullName}: تم الاحتفاظ بالنسخة الأحدث`);
        return { ...existing, conflict: true };
      }
      const after = await this.repo.update(existing.id, { ...data, deletedAt: null });
      await this.audit.log(meta, 'UPDATE', 'widow', existing.id, existing, after, after.fullName);
      return after;
    }
    const created = await this.repo.create({ ...data, martyrId: dto.martyrId, ...(dto.id ? { id: dto.id } : {}) });
    await this.audit.log(meta, 'CREATE', 'widow', created.id, null, created, created.fullName);
    return created;
  }

  async remove(id: string, meta: RequestMeta) {
    const w = await this.get(id);
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'widow', id, w, null, w.fullName);
    return { ok: true };
  }

  async export(q: WidowListQuery, format: ExportFormat, meta: RequestMeta) {
    const lang = meta.lang;
    const rows = await this.repo.findAll({ where: this.where(q), include: WidowsRepository.INCLUDE, orderBy: { createdAt: 'desc' } });
    const data = rows.map((r) => {
      const w = r as typeof r & { martyr: { fullName: string; nationalId: string; martyrdomDate: Date | null }; _count: { children: number } };
      return {
        fullName: w.fullName,
        nationalId: w.nationalId ?? '',
        martyr: w.martyr.fullName,
        martyrId: w.martyr.nationalId,
        martyrdomDate: fmtDate(w.martyr.martyrdomDate),
        phone: w.phone ?? '',
        wallet: w.walletNumber ?? '',
        status: (() => {
          const s = w as typeof w & { status?: string; remarriedAt?: Date | null; deathDate?: Date | null };
          const d = s.status === 'REMARRIED' ? s.remarriedAt : s.status === 'DECEASED' ? s.deathDate : null;
          return label('wifeStatus', s.status ?? 'WIDOW', lang) + (d ? ` (${fmtDate(d)})` : '');
        })(),
        children: w._count.children,
      };
    });
    await this.audit.log(meta, 'EXPORT', 'widow', null, null, { format, count: data.length }, `تقرير ${data.length} أرملة`);
    return this.exporter.table(format, lang === 'ar' ? 'سجل الأرامل' : 'Widows register', [
      { key: 'fullName', ar: 'اسم الأرملة', en: 'Widow name', width: 26 },
      { key: 'nationalId', ar: 'رقم الهوية', en: 'National ID', width: 14 },
      { key: 'martyr', ar: 'اسم الشهيد', en: 'Martyr', width: 26 },
      { key: 'martyrId', ar: 'هوية الشهيد', en: 'Martyr ID', width: 14 },
      { key: 'martyrdomDate', ar: 'تاريخ الاستشهاد', en: 'Martyrdom date', width: 13 },
      { key: 'phone', ar: 'رقم التواصل', en: 'Phone', width: 14 },
      { key: 'wallet', ar: 'رقم المحفظة', en: 'Wallet', width: 16 },
      { key: 'status', ar: 'الحالة', en: 'Status', width: 16 },
      { key: 'children', ar: 'عدد الأبناء', en: 'Children', width: 9 },
    ], data, lang);
  }
}
