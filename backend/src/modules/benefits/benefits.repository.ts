import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Benefit } from '../../generated/prisma/client.js';

@Injectable()
export class BenefitsRepository extends BaseRepository<Benefit> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.benefit as unknown as ModelDelegate;
  }

  static readonly INCLUDE = {
    martyr: { select: { id: true, fullName: true, nationalId: true, fileNumber: true, guardianPhone: true } },
    benefitType: { select: { id: true, name: true, isCash: true, isOther: true } },
    donor: { select: { id: true, name: true } },
  };

  /** دفعات التوزيع الجماعي */
  async batches(limit = 50) {
    const groups = await this.prisma.benefit.groupBy({
      by: ['batchId'],
      where: { batchId: { not: null }, deletedAt: null },
      _count: { _all: true },
      _max: { createdAt: true, date: true },
      orderBy: { _max: { createdAt: 'desc' } },
      take: limit,
    });
    const ids = groups.map((g) => g.batchId as string);
    const samples = await this.prisma.benefit.findMany({
      where: { batchId: { in: ids } },
      distinct: ['batchId'],
      include: { benefitType: { select: { name: true } }, donor: { select: { name: true } } },
    });
    const byId = new Map(samples.map((s) => [s.batchId, s]));
    return groups.map((g) => {
      const s = byId.get(g.batchId);
      return {
        batchId: g.batchId,
        count: g._count._all,
        date: g._max.date,
        createdAt: g._max.createdAt,
        type: s?.otherTypeText || s?.benefitType.name,
        donor: s?.donor?.name ?? null,
        amount: s?.amount ?? null,
        currency: s?.currency ?? null,
      };
    });
  }

  createBatch(rows: Record<string, unknown>[]) {
    return this.prisma.benefit.createMany({ data: rows as never, skipDuplicates: true });
  }
}
