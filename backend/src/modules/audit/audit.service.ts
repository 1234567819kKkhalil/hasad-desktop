import { Injectable, Logger } from '@nestjs/common';
import { AuditRepository } from './audit.repository.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import { dateRange } from '../../common/utils/dates.js';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'RESTORE'
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'EXPORT'
  | 'BACKUP'
  | 'RESTORE_BACKUP'
  | 'CONFLICT';

export interface AuditQuery {
  page?: number;
  pageSize?: number;
  entity?: string;
  action?: string;
  userId?: string;
  entityId?: string;
  from?: string;
  to?: string;
}

/** يحوّل أي قيمة (Decimal، Date...) لـ JSON نظيف للتخزين */
function plain(v: unknown): unknown {
  if (v === undefined) return undefined;
  return JSON.parse(JSON.stringify(v ?? null));
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly repo: AuditRepository) {}

  async log(
    meta: Partial<RequestMeta> | null,
    action: AuditAction,
    entity: string,
    entityId?: string | null,
    before?: unknown,
    after?: unknown,
    summary?: string,
  ): Promise<void> {
    try {
      await this.repo.create({
        userId: meta?.user?.id ?? null,
        userName: meta?.user?.fullName ?? null,
        ip: meta?.ip ?? null,
        action,
        entity,
        entityId: entityId ?? null,
        before: plain(before) ?? undefined,
        after: plain(after) ?? undefined,
        summary: summary ?? null,
      });
    } catch (e) {
      // سجل التدقيق ما لازم يوقف العملية الأصلية
      this.logger.error(`audit failed: ${(e as Error).message}`);
    }
  }

  list(q: AuditQuery) {
    const where: Record<string, unknown> = {};
    if (q.entity) where.entity = q.entity;
    if (q.action) where.action = q.action;
    if (q.userId) where.userId = q.userId;
    if (q.entityId) where.entityId = q.entityId;
    const range = dateRange(q.from, q.to);
    if (range) where.createdAt = range;
    return this.repo.findPaged({ where, page: q.page, pageSize: q.pageSize });
  }

  history(entityId: string) {
    return this.repo.findAll({ where: { entityId } });
  }

  async entities(): Promise<string[]> {
    return (await this.repo.distinctEntities()).map((e) => e.entity);
  }
}
