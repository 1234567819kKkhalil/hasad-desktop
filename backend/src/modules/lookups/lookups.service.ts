import { ConflictException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { BenefitTypesRepository, DonorsRepository } from './lookups.repository.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import type { BaseRepository } from '../../common/repository/base.repository.js';
import type { BenefitTypeDto, DonorDto, UpdateBenefitTypeDto, UpdateDonorDto } from './lookups.dto.js';

const DEFAULT_TYPES = [
  { name: 'طرد غذائي', isCash: false, isOther: false, sortOrder: 1 },
  { name: 'كسوة', isCash: false, isOther: false, sortOrder: 2 },
  { name: 'مساعدة نقدية', isCash: true, isOther: false, sortOrder: 3 },
  { name: 'لحمة', isCash: false, isOther: false, sortOrder: 4 },
  { name: 'أخرى', isCash: false, isOther: true, sortOrder: 99 },
];

@Injectable()
export class LookupsService implements OnApplicationBootstrap {
  constructor(
    private readonly types: BenefitTypesRepository,
    private readonly donors: DonorsRepository,
    private readonly audit: AuditService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if ((await this.types.count({}, true)) === 0) await this.types.createMany(DEFAULT_TYPES);
  }

  // ───── أنواع الاستفادات ─────
  listTypes() {
    return this.types.findAll({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  }

  async getType(id: string) {
    const t = await this.types.findById(id, undefined, true);
    if (!t) throw new NotFoundException('errors.notFound');
    return t;
  }

  createType(dto: BenefitTypeDto, meta: RequestMeta) {
    return this.createIn(this.types, 'benefitType', dto, meta);
  }
  updateType(id: string, dto: UpdateBenefitTypeDto, meta: RequestMeta) {
    return this.updateIn(this.types, 'benefitType', id, { ...dto }, meta);
  }
  removeType(id: string, meta: RequestMeta) {
    return this.removeIn(this.types, 'benefitType', id, meta);
  }

  // ───── المانحين ─────
  listDonors() {
    return this.donors.findAll({ orderBy: { name: 'asc' } });
  }
  createDonor(dto: DonorDto, meta: RequestMeta) {
    return this.createIn(this.donors, 'donor', dto, meta);
  }
  updateDonor(id: string, dto: UpdateDonorDto, meta: RequestMeta) {
    return this.updateIn(this.donors, 'donor', id, { ...dto }, meta);
  }
  removeDonor(id: string, meta: RequestMeta) {
    return this.removeIn(this.donors, 'donor', id, meta);
  }

  // ───── مشترك ─────
  private async createIn<T extends { id: string; name: string }>(
    repo: BaseRepository<T>, entity: string, dto: { id?: string; name: string }, meta: RequestMeta,
  ) {
    if (dto.id) {
      const existing = await repo.findById(dto.id, undefined, true);
      if (existing) return existing; // إعادة إرسال من الطابور بدون نت
    }
    const name = dto.name.trim();
    if (await repo.findOne({ name }, undefined, true)) throw new ConflictException('errors.duplicateName');
    const row = await repo.create({ ...dto, name });
    await this.audit.log(meta, 'CREATE', entity, row.id, null, row, row.name);
    return row;
  }

  private async updateIn<T extends { id: string; name: string }>(
    repo: BaseRepository<T>, entity: string, id: string, dto: Record<string, unknown>, meta: RequestMeta,
  ) {
    const before = await repo.findById(id);
    if (!before) throw new NotFoundException('errors.notFound');
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _ignored, ...data } = dto;
    if (typeof data.name === 'string') data.name = data.name.trim();
    const row = await repo.update(id, data);
    await this.audit.log(meta, 'UPDATE', entity, id, before, row, row.name);
    return row;
  }

  private async removeIn<T extends { id: string; name: string }>(
    repo: BaseRepository<T>, entity: string, id: string, meta: RequestMeta,
  ) {
    const before = await repo.findById(id);
    if (!before) throw new NotFoundException('errors.notFound');
    await repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', entity, id, before, null, before.name);
    return { ok: true };
  }
}
