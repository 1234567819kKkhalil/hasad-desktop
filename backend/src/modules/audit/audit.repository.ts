import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { AuditLog } from '../../generated/prisma/client.js';

@Injectable()
export class AuditRepository extends BaseRepository<AuditLog> {
  protected override readonly softDeletable = false;
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.auditLog as unknown as ModelDelegate;
  }

  distinctEntities(): Promise<{ entity: string }[]> {
    return this.prisma.auditLog.findMany({
      distinct: ['entity'],
      select: { entity: true },
    });
  }
}
