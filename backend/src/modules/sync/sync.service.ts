import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';

/**
 * نقل البيانات بالفلاشة بين الأجهزة (بدون إنترنت):
 * الموظف بيصدّر حزمة مشفّرة فيها اللي أضافه/عدّله (أو كل شي)، والأدمن بيستوردها.
 * الدمج بيعتمد على أرقام السجلات (UUID): الجديد بينضاف، والأحدث بيحدّث، والأقدم بيتجاهل.
 */

const MAGIC = Buffer.from('HSY1');

type Row = Record<string, unknown> & { id: string; updatedAt?: string | Date };

interface SyncData {
  benefitTypes: Row[];
  donors: Row[];
  martyrs: Row[];
  wives: Row[];
  children: Row[];
  documents: Row[];
  benefits: Row[];
  visits: Row[];
}

interface SyncPackage {
  app: 'hasad-sync';
  version: 1;
  packedAt: string;
  since: string | null;
  from: { code: string | null; name: string; host: string };
  data: SyncData;
}

type Counter = { added: number; updated: number; skipped: number };
const TABLES = ['benefitTypes', 'donors', 'martyrs', 'wives', 'children', 'documents', 'benefits', 'visits'] as const;

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private key(): Buffer {
    const k = process.env.BACKUP_KEY;
    if (!k || k.length < 32) throw new Error('BACKUP_KEY must be set');
    return createHash('sha256').update(`sync:${k}`).digest();
  }

  private encrypt(data: Buffer): Buffer {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key(), iv);
    const enc = Buffer.concat([c.update(data), c.final()]);
    return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
  }

  private decrypt(buf: Buffer): SyncPackage {
    try {
      if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error('magic');
      const d = createDecipheriv('aes-256-gcm', this.key(), buf.subarray(4, 16));
      d.setAuthTag(buf.subarray(16, 32));
      const plain = Buffer.concat([d.update(buf.subarray(32)), d.final()]);
      const pkg = JSON.parse(gunzipSync(plain).toString('utf8')) as SyncPackage;
      if (pkg.app !== 'hasad-sync' || !pkg.data) throw new Error('payload');
      return pkg;
    } catch {
      throw new BadRequestException('errors.syncInvalid');
    }
  }

  /** آخر تصدير (عشان "الجديد من آخر مرة") وسجل العمليات */
  async status() {
    const [lastExport, history] = await Promise.all([
      this.prisma.syncLog.findFirst({ where: { direction: 'EXPORT' }, orderBy: { createdAt: 'desc' } }),
      this.prisma.syncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    return { lastExportAt: lastExport?.packedAt ?? null, history };
  }

  /** تجهيز حزمة: كل البيانات، أو اللي تغيّر من آخر تصدير */
  async export(mode: 'changes' | 'all', meta: RequestMeta) {
    const p = this.prisma;
    const last = mode === 'changes' ? await p.syncLog.findFirst({ where: { direction: 'EXPORT' }, orderBy: { createdAt: 'desc' } }) : null;
    const since = last?.packedAt ?? null;
    const packedAt = new Date();
    const changed = since ? { updatedAt: { gt: since } } : {};

    // بالتسلسل (مش مع بعض) عشان ما نستهلك ذاكرة الجهاز مرة وحدة، خصوصاً الصور
    const benefitTypes = await p.benefitType.findMany({ where: changed });
    const donors = await p.donor.findMany({ where: changed });
    const wives = await p.wife.findMany({ where: changed });
    const children = await p.child.findMany({ where: changed });
    const benefits = await p.benefit.findMany({ where: changed });
    const visits = await p.visit.findMany({ where: changed });
    const docIds = await p.document.findMany({ where: changed, select: { id: true } });
    const documents: Awaited<ReturnType<typeof p.document.findMany<{ omit: { data: false } }>>> = [];
    for (let i = 0; i < docIds.length; i += 20) {
      documents.push(...(await p.document.findMany({ where: { id: { in: docIds.slice(i, i + 20).map((x) => x.id) } }, omit: { data: false } })));
    }
    // أي شهيد تغيّر، أو إله سجل تغيّر (عشان الأدمن يكون عنده الأسرة كاملة قبل الأبناء والاستفادات)
    const parentIds = new Set<string>([...wives, ...children, ...documents, ...benefits, ...visits].map((r) => r.martyrId));
    const martyrs = await p.martyr.findMany({
      where: since ? { OR: [{ updatedAt: { gt: since } }, { id: { in: [...parentIds] } }] } : {},
    });
    // الأنواع والجهات اللي بتستخدمها الاستفادات المصدّرة
    const typeIds = new Set(benefits.map((b) => b.benefitTypeId));
    const donorIds = new Set(benefits.map((b) => b.donorId).filter(Boolean) as string[]);
    const extraTypes = since ? await p.benefitType.findMany({ where: { id: { in: [...typeIds].filter((id) => !benefitTypes.some((t) => t.id === id)) } } }) : [];
    const extraDonors = since ? await p.donor.findMany({ where: { id: { in: [...donorIds].filter((id) => !donors.some((d) => d.id === id)) } } }) : [];

    const data: SyncData = {
      benefitTypes: [...benefitTypes, ...extraTypes] as unknown as Row[],
      donors: [...donors, ...extraDonors] as unknown as Row[],
      martyrs: martyrs as unknown as Row[],
      wives: wives as unknown as Row[],
      children: children as unknown as Row[],
      documents: documents.map((d) => ({ ...d, data: d.data ? Buffer.from(d.data).toString('base64') : null })) as unknown as Row[],
      benefits: benefits as unknown as Row[],
      visits: visits as unknown as Row[],
    };
    const pkg: SyncPackage = {
      app: 'hasad-sync',
      version: 1,
      packedAt: packedAt.toISOString(),
      since: since?.toISOString() ?? null,
      from: { code: meta.user.code ?? null, name: meta.user.fullName, host: hostname() },
      data,
    };
    const buffer = this.encrypt(gzipSync(Buffer.from(JSON.stringify(pkg))));
    const counts = Object.fromEntries(TABLES.map((k) => [k, data[k].length]));
    const stamp = packedAt.toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const fileName = `hasad-sync-${meta.user.code ?? meta.user.username}-${stamp}.hsy`;
    await p.syncLog.create({
      data: { direction: 'EXPORT', sinceAt: since, packedAt, fileName, userCode: meta.user.code ?? null, userName: meta.user.fullName, sourceId: hostname(), summary: counts },
    });
    await this.audit.log(meta, 'EXPORT', 'sync', null, null, { mode, since, counts }, `تصدير حزمة نقل بيانات (${mode === 'all' ? 'الكل' : 'الجديد'})`);
    return { buffer, mime: 'application/octet-stream', filename: fileName };
  }

  /** استيراد حزمة موظف ودمجها بدون تكرار */
  async import(buf: Buffer, originalName: string, meta: RequestMeta) {
    const pkg = this.decrypt(buf);
    const d = pkg.data;
    const fromCode = pkg.from.code;
    const summary: Record<string, Counter> = Object.fromEntries(TABLES.map((k) => [k, { added: 0, updated: 0, skipped: 0 }]));
    const merged: string[] = [];
    const newer = (inc: Row, cur: { updatedAt: Date }) => !!inc.updatedAt && new Date(inc.updatedAt) > cur.updatedAt;
    const strip = (r: Row, ...keys: string[]) => {
      const o: Record<string, unknown> = { ...r };
      for (const k of keys) delete o[k];
      return o;
    };

    await this.prisma.$transaction(
      async (tx) => {
        // أنواع الاستفادات والجهات المانحة: نفس الاسم = نفس السجل
        const typeMap = new Map<string, string>();
        for (const r of d.benefitTypes ?? []) {
          const byId = await tx.benefitType.findUnique({ where: { id: r.id } });
          const target = byId ?? (await tx.benefitType.findUnique({ where: { name: String(r.name) } }));
          if (!target) {
            await tx.benefitType.create({ data: r as never });
            summary.benefitTypes.added++;
            typeMap.set(r.id, r.id);
          } else {
            typeMap.set(r.id, target.id);
            summary.benefitTypes.skipped++;
          }
        }
        const donorMap = new Map<string, string>();
        for (const r of d.donors ?? []) {
          const byId = await tx.donor.findUnique({ where: { id: r.id } });
          const target = byId ?? (await tx.donor.findUnique({ where: { name: String(r.name) } }));
          if (!target) {
            await tx.donor.create({ data: r as never });
            summary.donors.added++;
            donorMap.set(r.id, r.id);
          } else {
            donorMap.set(r.id, target.id);
            if (byId && newer(r, byId)) {
              await tx.donor.update({ where: { id: byId.id }, data: strip(r, 'id', 'name') as never });
              summary.donors.updated++;
            } else summary.donors.skipped++;
          }
        }

        // الشهداء: نفس رقم الهوية = نفس الأسرة (حتى لو موظفين أضافوها كل واحد عنده)
        const martyrMap = new Map<string, string>();
        for (const r of d.martyrs ?? []) {
          const byId = await tx.martyr.findUnique({ where: { id: r.id } });
          const target = byId ?? (await tx.martyr.findUnique({ where: { nationalId: String(r.nationalId) } }));
          if (!target) {
            await tx.martyr.create({ data: { ...strip(r, 'fileNumber', 'createdById'), enteredBy: (r.enteredBy as string) ?? fromCode } as never });
            martyrMap.set(r.id, r.id);
            summary.martyrs.added++;
            continue;
          }
          martyrMap.set(r.id, target.id);
          if (!byId) merged.push(String(r.fullName));
          if (newer(r, target)) {
            await tx.martyr.update({
              where: { id: target.id },
              data: { ...strip(r, 'id', 'fileNumber', 'createdById', 'createdAt', 'enteredBy'), ...(target.enteredBy ? {} : { enteredBy: (r.enteredBy as string) ?? fromCode }) } as never,
            });
            summary.martyrs.updated++;
          } else summary.martyrs.skipped++;
        }
        const mid = (id: unknown) => martyrMap.get(String(id)) ?? String(id);

        const upsert = async (
          table: 'wives' | 'children' | 'documents' | 'benefits' | 'visits',
          model: { findUnique: (a: unknown) => Promise<{ updatedAt: Date } | null>; create: (a: unknown) => Promise<unknown>; update: (a: unknown) => Promise<unknown> },
          rows: Row[],
          fix: (r: Row) => Record<string, unknown>,
        ) => {
          for (const r of rows ?? []) {
            const cur = await model.findUnique({ where: { id: r.id } });
            const data = fix(r);
            if (!cur) {
              await model.create({ data });
              summary[table].added++;
            } else if (newer(r, cur)) {
              const { id: _id, createdAt: _c, ...rest } = data;
              void _id;
              void _c;
              await model.update({ where: { id: r.id }, data: rest });
              summary[table].updated++;
            } else summary[table].skipped++;
          }
        };

        await upsert('wives', tx.wife as never, d.wives, (r) => ({ ...r, martyrId: mid(r.martyrId) }));
        await upsert('children', tx.child as never, d.children, (r) => ({ ...r, martyrId: mid(r.martyrId) }));
        await upsert('documents', tx.document as never, d.documents, (r) => ({
          ...r,
          martyrId: mid(r.martyrId),
          data: r.data ? Buffer.from(String(r.data), 'base64') : null,
        }));
        await upsert('benefits', tx.benefit as never, d.benefits, (r) => ({
          ...strip(r, 'createdById'),
          martyrId: mid(r.martyrId),
          benefitTypeId: typeMap.get(String(r.benefitTypeId)) ?? r.benefitTypeId,
          donorId: r.donorId ? donorMap.get(String(r.donorId)) ?? r.donorId : null,
          enteredBy: (r.enteredBy as string) ?? fromCode,
        }));
        await upsert('visits', tx.visit as never, d.visits, (r) => ({
          ...strip(r, 'createdById'),
          martyrId: mid(r.martyrId),
          enteredBy: (r.enteredBy as string) ?? fromCode,
        }));

        await tx.syncLog.create({
          data: {
            direction: 'IMPORT',
            sinceAt: pkg.since ? new Date(pkg.since) : null,
            packedAt: new Date(pkg.packedAt),
            fileName: originalName,
            userCode: fromCode,
            userName: pkg.from.name,
            sourceId: pkg.from.host,
            summary: { ...summary, merged } as never,
          },
        });
      },
      { timeout: 600_000, maxWait: 30_000 },
    );
    await this.audit.log(meta, 'CREATE', 'sync', null, null, { from: pkg.from, summary, merged }, `استيراد بيانات من الموظف ${fromCode ?? pkg.from.name}`);
    this.logger.log(`Imported sync package from ${fromCode ?? pkg.from.name}`);
    return { from: pkg.from, packedAt: pkg.packedAt, since: pkg.since, summary, merged };
  }
}
