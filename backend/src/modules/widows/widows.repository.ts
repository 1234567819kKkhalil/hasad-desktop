import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Wife } from '../../generated/prisma/client.js';

/** الأرامل = سجلات زوجات الشهداء (بدون تكرار بيانات) */
@Injectable()
export class WidowsRepository extends BaseRepository<Wife> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.wife as unknown as ModelDelegate;
  }

  static readonly INCLUDE = {
    martyr: { select: { id: true, fullName: true, nationalId: true, fileNumber: true, classification: true, martyrdomDate: true } },
    _count: { select: { children: { where: { deletedAt: null } } } },
  };
}
