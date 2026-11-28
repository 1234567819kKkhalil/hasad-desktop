import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';

export interface Range {
  from?: Date;
  to?: Date;
}

const n = (v: unknown) => Number(v ?? 0);

/** استعلامات تجميعية للإحصائيات (قراءة فقط) */
@Injectable()
export class StatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private created(r: Range, col = '"createdAt"') {
    const parts: Prisma.Sql[] = [];
    if (r.from) parts.push(Prisma.sql`${Prisma.raw(col)} >= ${r.from}`);
    if (r.to) parts.push(Prisma.sql`${Prisma.raw(col)} <= ${r.to}`);
    return parts.length ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}` : Prisma.empty;
  }

  async totals(r: Range) {
    const [row] = await this.prisma.$queryRaw<Record<string, bigint>[]>`
      SELECT
        (SELECT count(*) FROM martyrs WHERE "deletedAt" IS NULL) AS martyrs,
        (SELECT count(*) FROM martyrs WHERE "deletedAt" IS NULL ${this.created(r)}) AS "martyrsInRange",
        (SELECT count(*) FROM wives w JOIN martyrs m ON m.id = w."martyrId" WHERE w."deletedAt" IS NULL AND m."deletedAt" IS NULL AND w."isRemarried" = false) AS widows,
        (SELECT count(*) FROM children c JOIN martyrs m ON m.id = c."martyrId" WHERE c."deletedAt" IS NULL AND m."deletedAt" IS NULL) AS orphans,
        (SELECT count(*) FROM benefits b JOIN martyrs m ON m.id = b."martyrId" WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL) AS benefits,
        (SELECT count(*) FROM benefits b JOIN martyrs m ON m.id = b."martyrId" WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL ${this.created(r, 'b."date"')}) AS "benefitsInRange",
        (SELECT count(DISTINCT b."martyrId") FROM benefits b JOIN martyrs m ON m.id = b."martyrId" WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL ${this.created(r, 'b."date"')}) AS "familiesServed"
    `;
    return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, n(v)]));
  }

  async cashByCurrency(r: Range) {
    const rows = await this.prisma.$queryRaw<{ currency: string; total: unknown }[]>`
      SELECT coalesce(b.currency, 'ILS') AS currency, sum(b.amount) AS total
      FROM benefits b JOIN martyrs m ON m.id = b."martyrId"
      WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL AND b.amount IS NOT NULL ${this.created(r, 'b."date"')}
      GROUP BY 1 ORDER BY 2 DESC`;
    return rows.map((x) => ({ currency: x.currency, total: n(x.total) }));
  }

  async martyrsOverTime(r: Range, unit: 'day' | 'week' | 'month') {
    const rows = await this.prisma.$queryRaw<{ bucket: Date; count: bigint }[]>`
      SELECT date_trunc(${unit}, "createdAt") AS bucket, count(*) AS count
      FROM martyrs WHERE "deletedAt" IS NULL ${this.created(r)}
      GROUP BY 1 ORDER BY 1`;
    return rows.map((x) => ({ bucket: x.bucket, count: n(x.count) }));
  }

  async benefitsOverTime(r: Range, unit: 'day' | 'week' | 'month') {
    const rows = await this.prisma.$queryRaw<{ bucket: Date; count: bigint }[]>`
      SELECT date_trunc(${unit}, b."date") AS bucket, count(*) AS count
      FROM benefits b JOIN martyrs m ON m.id = b."martyrId"
      WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL ${this.created(r, 'b."date"')}
      GROUP BY 1 ORDER BY 1`;
    return rows.map((x) => ({ bucket: x.bucket, count: n(x.count) }));
  }

  async benefitsByType(r: Range) {
    const rows = await this.prisma.$queryRaw<{ name: string; count: bigint }[]>`
      SELECT coalesce(nullif(b."otherTypeText", ''), t.name) AS name, count(*) AS count
      FROM benefits b JOIN benefit_types t ON t.id = b."benefitTypeId" JOIN martyrs m ON m.id = b."martyrId"
      WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL ${this.created(r, 'b."date"')}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 15`;
    return rows.map((x) => ({ name: x.name, count: n(x.count) }));
  }

  async benefitsByDonor(r: Range) {
    const rows = await this.prisma.$queryRaw<{ name: string | null; count: bigint }[]>`
      SELECT d.name AS name, count(*) AS count
      FROM benefits b LEFT JOIN donors d ON d.id = b."donorId" JOIN martyrs m ON m.id = b."martyrId"
      WHERE b."deletedAt" IS NULL AND m."deletedAt" IS NULL ${this.created(r, 'b."date"')}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 12`;
    return rows.map((x) => ({ name: x.name, count: n(x.count) }));
  }

  async byClassification() {
    const rows = await this.prisma.$queryRaw<{ key: string; count: bigint }[]>`
      SELECT classification::text AS key, count(*) AS count FROM martyrs WHERE "deletedAt" IS NULL GROUP BY 1`;
    return rows.map((x) => ({ key: x.key, count: n(x.count) }));
  }

  async orphansByAge() {
    const rows = await this.prisma.$queryRaw<{ bucket: string; gender: string; count: bigint }[]>`
      SELECT CASE
          WHEN c."birthDate" IS NULL THEN 'unknown'
          WHEN age(c."birthDate") < interval '6 years' THEN '0-5'
          WHEN age(c."birthDate") < interval '12 years' THEN '6-11'
          WHEN age(c."birthDate") < interval '18 years' THEN '12-17'
          ELSE '18+' END AS bucket,
        c.gender::text AS gender, count(*) AS count
      FROM children c JOIN martyrs m ON m.id = c."martyrId"
      WHERE c."deletedAt" IS NULL AND m."deletedAt" IS NULL
      GROUP BY 1, 2`;
    return rows.map((x) => ({ bucket: x.bucket, gender: x.gender, count: n(x.count) }));
  }

  /** أسر ما استفادت من مدة (أو أبداً) */
  async familiesWithoutBenefit(sinceDays: number, limit = 10) {
    const rows = await this.prisma.$queryRaw<{ id: string; fullName: string; fileNumber: number; last: Date | null; classification: string }[]>`
      SELECT m.id, m."fullName", m."fileNumber", m.classification::text AS classification, max(b."date") AS last
      FROM martyrs m LEFT JOIN benefits b ON b."martyrId" = m.id AND b."deletedAt" IS NULL
      WHERE m."deletedAt" IS NULL
      GROUP BY m.id
      HAVING max(b."date") IS NULL OR max(b."date") < now() - make_interval(days => ${sinceDays})
      ORDER BY max(b."date") NULLS FIRST, m."createdAt"
      LIMIT ${limit}`;
    const [{ count }] = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count FROM (
        SELECT m.id FROM martyrs m LEFT JOIN benefits b ON b."martyrId" = m.id AND b."deletedAt" IS NULL
        WHERE m."deletedAt" IS NULL GROUP BY m.id
        HAVING max(b."date") IS NULL OR max(b."date") < now() - make_interval(days => ${sinceDays})
      ) t`;
    return { count: n(count), items: rows };
  }
}
