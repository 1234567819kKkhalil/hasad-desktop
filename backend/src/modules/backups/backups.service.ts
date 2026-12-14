import { BadRequestException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { deriveKey, openJson, sealJson } from '../../common/utils/sealed-file.js';
import { BackupsRepository, type DatabaseDump } from './backups.repository.js';
import { AuditService } from '../audit/audit.service.js';
import { UPLOAD_DIR } from '../martyrs/documents.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';

const MAGIC = 'HSD1';
/** مجلد النسخ القديمة (قبل التخزين بقاعدة البيانات) */
export const BACKUP_DIR = resolve(process.env.BACKUP_DIR ?? join(process.cwd(), '..', 'backups'));

/** النسخ صارت تنحفظ بقاعدة البيانات نفسها، فبنحتفظ بعدد أقل عشان المساحة */
const KEEP = { DAILY: 7, MONTHLY: 6, MANUAL: 5 } as const;

interface BackupPayload {
  app: 'hasad';
  version: 1 | 2;
  createdAt: string;
  db: DatabaseDump;
  files: Record<string, string>;
}

@Injectable()
export class BackupsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BackupsService.name);
  private running = false;
  constructor(
    private readonly repo: BackupsRepository,
    private readonly audit: AuditService,
  ) {}

  /** أول ما يشتغل البرنامج: بنعمل نسخة إذا آخر وحدة أقدم من يوم (الجهاز ممكن يكون مطفي الساعة 2) */
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    setTimeout(() => void this.runIfDue(), 15_000);
  }

  async runIfDue() {
    const last = await this.repo.findOne({ success: true });
    const ageH = last ? (Date.now() - last.createdAt.getTime()) / 3_600_000 : Infinity;
    if (ageH > 20) return this.run(new Date().getDate() === 1 ? 'MONTHLY' : 'DAILY').catch(() => null);
    return null;
  }

  @Cron('0 2 * * *')
  async scheduled() {
    if (process.env.NODE_ENV === 'test') return;
    await this.run(new Date().getDate() === 1 ? 'MONTHLY' : 'DAILY').catch(() => undefined);
  }

  list() {
    return this.repo.findAll({ orderBy: { createdAt: 'desc' } });
  }

  async health() {
    const last = await this.repo.findOne({});
    const lastOk = await this.repo.findOne({ success: true });
    if (last && !last.success)
      return { ok: false, reason: `فشل آخر نسخ احتياطي: ${last.error ?? ''}`.trim(), lastAttempt: last.createdAt, lastSuccess: lastOk?.createdAt ?? null };
    if (!lastOk || Date.now() - lastOk.createdAt.getTime() > 48 * 3_600_000)
      return { ok: false, reason: 'لا توجد نسخة احتياطية ناجحة خلال آخر 48 ساعة', lastAttempt: last?.createdAt ?? null, lastSuccess: lastOk?.createdAt ?? null };
    return { ok: true, reason: '', lastAttempt: last?.createdAt ?? null, lastSuccess: lastOk.createdAt };
  }

  private decrypt(buf: Buffer): BackupPayload {
    const payload = openJson<BackupPayload>(MAGIC, deriveKey(), buf);
    if (!payload || payload.app !== 'hasad' || !payload.db) throw new BadRequestException('errors.backupInvalid');
    return payload;
  }

  async run(kind: 'DAILY' | 'MONTHLY' | 'MANUAL', meta?: RequestMeta) {
    if (this.running) throw new BadRequestException('errors.validation');
    this.running = true;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `hasad-${kind.toLowerCase()}-${stamp}.hsd`;
    try {
      const db = await this.repo.dumpAll();
      // ملفات قديمة لسا على المجلد (قبل نقلها لقاعدة البيانات)
      const files: Record<string, string> = {};
      if (existsSync(UPLOAD_DIR)) {
        const inDb = new Set((db.documents as { fileName: string; data?: string | null }[]).filter((d) => d.data).map((d) => d.fileName));
        for (const name of await readdir(UPLOAD_DIR)) {
          if (inDb.has(name)) continue;
          const p = join(UPLOAD_DIR, name);
          if ((await stat(p)).isFile()) files[name] = (await readFile(p)).toString('base64');
        }
      }
      const payload: BackupPayload = { app: 'hasad', version: 2, createdAt: new Date().toISOString(), db, files };
      const out = sealJson(MAGIC, deriveKey(), payload);
      const rec = await this.repo.create({ fileName, size: out.length, kind, success: true, data: out });
      // على الجهاز: كمان نسخة كملف عادي بالمجلد، عشان سهل تنسخ على فلاشة
      {
        await mkdir(BACKUP_DIR, { recursive: true }).catch(() => undefined);
        await writeFile(join(BACKUP_DIR, fileName), out).catch((e) => this.logger.warn(`Backup file copy failed: ${(e as Error).message}`));
      }
      delete (rec as { data?: unknown }).data;
      await this.audit.log(meta ?? null, 'BACKUP', 'backup', rec.id, null, { fileName, size: out.length, kind }, fileName);
      await this.prune(kind);
      this.logger.log(`Backup created ${fileName} (${Math.round(out.length / 1024)} KB)`);
      return rec;
    } catch (e) {
      const error = (e as Error).message;
      this.logger.error(`Backup failed: ${error}`);
      await this.repo.create({ fileName, size: 0, kind, success: false, error: error.slice(0, 500) });
      throw e;
    } finally {
      this.running = false;
    }
  }

  private async prune(kind: keyof typeof KEEP) {
    const all = await this.repo.findAll({ where: { kind, success: true }, orderBy: { createdAt: 'desc' } });
    for (const old of all.slice(KEEP[kind])) {
      await unlink(join(BACKUP_DIR, old.fileName)).catch(() => undefined);
      await this.repo.delete(old.id);
    }
    // سجلات الفشل القديمة ما إلها لازمة
    await this.repo.deleteFailedOlderThan(new Date(Date.now() - 14 * 86_400_000));
  }

  /** محتوى النسخة: من قاعدة البيانات، أو من المجلد للنسخ القديمة */
  async content(id: string) {
    const rec = await this.repo.findWithData(id);
    if (!rec || !rec.success) throw new NotFoundException('errors.notFound');
    if (rec.data) return { buffer: Buffer.from(rec.data), rec };
    const path = join(BACKUP_DIR, rec.fileName);
    if (!existsSync(path)) throw new NotFoundException('errors.notFound');
    return { buffer: await readFile(path), rec };
  }

  async restoreFromRecord(id: string, meta: RequestMeta) {
    const { buffer, rec } = await this.content(id);
    return this.restoreBuffer(buffer, rec.fileName, meta);
  }

  async restoreBuffer(buf: Buffer, name: string, meta: RequestMeta) {
    const payload = this.decrypt(buf);
    // نسخة أمان قبل الاسترجاع
    await this.run('MANUAL', meta).catch(() => undefined);
    // الملفات اللي كانت على المجلد بتنحط داخل قاعدة البيانات
    const files = payload.files ?? {};
    const docs = (payload.db.documents as { fileName: string; data?: string | null }[]).map((d) => ({
      ...d,
      data: d.data ? Buffer.from(d.data, 'base64') : files[d.fileName] ? Buffer.from(files[d.fileName], 'base64') : null,
    }));
    await this.repo.restoreAll({ ...payload.db, documents: docs });
    await this.audit.log(meta, 'RESTORE_BACKUP', 'backup', null, null, { name, createdAt: payload.createdAt }, `استرجاع ${name}`);
    return { ok: true, restoredFrom: payload.createdAt };
  }
}
