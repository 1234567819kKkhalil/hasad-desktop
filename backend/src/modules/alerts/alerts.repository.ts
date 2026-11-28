import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';

/** استعلامات قراءة لحساب التنبيهات */
@Injectable()
export class AlertsRepository {
  constructor(private readonly prisma: PrismaService) {}

  familiesForCompleteness() {
    return this.prisma.martyr.findMany({
      where: { deletedAt: null },
      select: {
        id: true, fullName: true, fileNumber: true, guardianName: true,
        documents: { where: { deletedAt: null }, select: { kind: true, ownerId: true } },
        children: { where: { deletedAt: null }, select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  childrenBornBetween(from: Date, to: Date) {
    return this.prisma.child.findMany({
      where: { deletedAt: null, martyr: { deletedAt: null }, birthDate: { gte: from, lte: to } },
      select: { id: true, fullName: true, birthDate: true, martyr: { select: { id: true, fullName: true } } },
      orderBy: { birthDate: 'asc' },
    });
  }

  countChildrenBornBefore(d: Date) {
    return this.prisma.child.count({
      where: { deletedAt: null, martyr: { deletedAt: null }, birthDate: { lte: d } },
    });
  }

  /** أرقام هوية مكررة بين أكثر من أسرة (زوجات/أبناء/شهداء) */
  duplicateIds() {
    return this.prisma.$queryRaw<{ nationalId: string; families: string[]; names: string[] }[]>`
      SELECT x."nationalId", array_agg(DISTINCT x."martyrId"::text) AS families, array_agg(DISTINCT x.name) AS names
      FROM (
        SELECT w."nationalId", w."martyrId", w."fullName" AS name FROM wives w JOIN martyrs m ON m.id = w."martyrId"
          WHERE w."deletedAt" IS NULL AND m."deletedAt" IS NULL AND w."nationalId" IS NOT NULL
        UNION ALL
        SELECT c."nationalId", c."martyrId", c."fullName" FROM children c JOIN martyrs m ON m.id = c."martyrId"
          WHERE c."deletedAt" IS NULL AND m."deletedAt" IS NULL AND c."nationalId" IS NOT NULL
        UNION ALL
        SELECT m."nationalId", m.id, m."fullName" FROM martyrs m WHERE m."deletedAt" IS NULL
      ) x
      GROUP BY x."nationalId"
      HAVING count(DISTINCT x."martyrId") > 1
      LIMIT 100`;
  }

  /** شهداء بنفس الاسم (بعد توحيد الحروف) */
  duplicateNames() {
    return this.prisma.$queryRaw<{ nameNorm: string; ids: string[]; names: string[] }[]>`
      SELECT "nameNorm", array_agg(id::text) AS ids, array_agg("fullName") AS names
      FROM martyrs WHERE "deletedAt" IS NULL
      GROUP BY "nameNorm" HAVING count(*) > 1 LIMIT 100`;
  }
}
