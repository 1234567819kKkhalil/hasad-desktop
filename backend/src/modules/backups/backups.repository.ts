import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { BackupRecord } from '../../generated/prisma/client.js';

export interface DatabaseDump {
  users: unknown[];
  benefitTypes: unknown[];
  donors: unknown[];
  martyrs: unknown[];
  wives: unknown[];
  children: unknown[];
  documents: unknown[];
  benefits: unknown[];
  visits?: unknown[];
  auditLogs: unknown[];
}

@Injectable()
export class BackupsRepository extends BaseRepository<BackupRecord> {
  protected override readonly softDeletable = false;
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.backupRecord as unknown as ModelDelegate;
  }

  delete(id: string) {
    return this.prisma.backupRecord.delete({ where: { id } });
  }

  deleteFailedOlderThan(d: Date) {
    return this.prisma.backupRecord.deleteMany({ where: { success: false, createdAt: { lt: d } } });
  }

  findWithData(id: string) {
    return this.prisma.backupRecord.findUnique({ where: { id }, omit: { data: false } });
  }

  async dumpAll(): Promise<DatabaseDump> {
    const p = this.prisma;
    const [users, benefitTypes, donors, martyrs, wives, children, docs, benefits, visits, auditLogs] = await Promise.all([
      p.user.findMany(), p.benefitType.findMany(), p.donor.findMany(), p.martyr.findMany(),
      p.wife.findMany(), p.child.findMany(), p.document.findMany({ omit: { data: false } }), p.benefit.findMany(),
      p.visit.findMany(), p.auditLog.findMany(),
    ]);
    // محتوى الملفات بيتخزن base64 داخل النسخة
    const documents = docs.map((d) => ({ ...d, data: d.data ? Buffer.from(d.data).toString('base64') : null }));
    return { users, benefitTypes, donors, martyrs, wives, children, documents, benefits, visits, auditLogs };
  }

  /** استبدال كامل للبيانات بمحتوى النسخة (في معاملة وحدة) */
  async restoreAll(d: DatabaseDump): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.visit.deleteMany();
        await tx.benefit.deleteMany();
        await tx.document.deleteMany();
        await tx.child.deleteMany();
        await tx.wife.deleteMany();
        await tx.martyr.deleteMany();
        await tx.benefitType.deleteMany();
        await tx.donor.deleteMany();
        await tx.auditLog.deleteMany();
        await tx.user.deleteMany();
        const put = async (fn: (a: { data: never }) => Promise<unknown>, rows: unknown[]) => {
          for (let i = 0; i < rows.length; i += 1000) await fn({ data: rows.slice(i, i + 1000) as never });
        };
        await put((a) => tx.user.createMany(a), d.users);
        await put((a) => tx.benefitType.createMany(a), d.benefitTypes);
        await put((a) => tx.donor.createMany(a), d.donors);
        await put((a) => tx.martyr.createMany(a), d.martyrs);
        await put((a) => tx.wife.createMany(a), d.wives);
        await put((a) => tx.child.createMany(a), d.children);
        await put((a) => tx.document.createMany(a), d.documents);
        await put((a) => tx.benefit.createMany(a), d.benefits);
        await put((a) => tx.visit.createMany(a), d.visits ?? []);
        await put((a) => tx.auditLog.createMany(a), d.auditLogs);
        await tx.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('martyrs','fileNumber'), coalesce((SELECT max("fileNumber") FROM martyrs), 0) + 1, false)`,
        );
      },
      { timeout: 600_000, maxWait: 30_000 },
    );
  }
}
