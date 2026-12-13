import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Visit } from '../../generated/prisma/client.js';

/** جدول زيارات أهالي الشهداء */
@Injectable()
export class VisitsRepository extends BaseRepository<Visit> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.visit as unknown as ModelDelegate;
  }

  static readonly INCLUDE = {
    martyr: {
      select: { id: true, fullName: true, nationalId: true, fileNumber: true, classification: true, address: true, guardianName: true, guardianPhone: true },
    },
  };

  groupByStatus() {
    return this.prisma.visit.groupBy({ by: ['status'], where: { deletedAt: null, martyr: { deletedAt: null } }, _count: { _all: true } });
  }
}
