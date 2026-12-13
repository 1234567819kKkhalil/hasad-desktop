import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { mkdirSync, existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DocumentsRepository } from './documents.repository.js';
import { MartyrsService } from './martyrs.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import type { UploadDocumentDto } from './martyrs.dto.js';

/** مجلد الملفات القديمة (قبل التخزين بقاعدة البيانات). أونلاين ما في مجلد. */
export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
if (!process.env.VERCEL) {
  try {
    mkdirSync(UPLOAD_DIR, { recursive: true });
  } catch {
    /* read-only FS */
  }
}

const WORD_MIME = ['application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf', ...WORD_MIME];
/** أنواع مسموحة لكل ورقة: الصورة صور بس، والسيرة PDF أو Word */
const KIND_MIME: Record<string, string[]> = {
  PHOTO: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  CHILD_PHOTO: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  BIOGRAPHY: ['application/pdf', ...WORD_MIME],
};

const EXT: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'application/pdf': '.pdf',
  'application/msword': '.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

@Injectable()
export class DocumentsService {
  constructor(
    private readonly repo: DocumentsRepository,
    private readonly martyrs: MartyrsService,
    private readonly audit: AuditService,
  ) {}

  list(martyrId: string) {
    return this.repo.findAll({ where: { martyrId }, orderBy: { createdAt: 'asc' } });
  }

  async upload(martyrId: string, file: Express.Multer.File | undefined, dto: UploadDocumentDto, meta: RequestMeta) {
    if (!file?.buffer) throw new BadRequestException('errors.invalidFile');
    if (dto.id) {
      const existing = await this.repo.findById(dto.id, undefined, true);
      if (existing) return existing;
    }
    if (!ALLOWED_MIME.includes(file.mimetype)) throw new BadRequestException('errors.invalidFile');
    if (KIND_MIME[dto.kind] && !KIND_MIME[dto.kind].includes(file.mimetype)) throw new BadRequestException('errors.invalidFile');
    if (!(await this.martyrs.exists(martyrId))) throw new NotFoundException('errors.notFound');
    // الوثائق الفردية (شهادة وفاة، هوية...) نسخة وحدة: الجديد بيحل محل القديم
    if (dto.kind !== 'OTHER') {
      const old = await this.repo.findAll({ where: { martyrId, kind: dto.kind, ownerId: dto.ownerId ?? null } });
      for (const o of old) await this.repo.softDelete(o.id);
    }
    const doc = (await this.repo.create({
      ...(dto.id ? { id: dto.id } : {}),
      martyrId,
      kind: dto.kind,
      ownerId: dto.ownerId ?? null,
      title: dto.title?.trim() || null,
      fileName: `${randomUUID()}${EXT[file.mimetype] ?? ''}`,
      originalName: Buffer.from(file.originalname, 'latin1').toString('utf8'),
      mimeType: file.mimetype,
      size: file.size,
      data: file.buffer,
    })) as Record<string, unknown>
    delete doc.data
    await this.audit.log(meta, 'CREATE', 'document', String(doc.id), null, doc, `${dto.kind} → ${martyrId}`);
    return doc;
  }

  /** محتوى الملف: من قاعدة البيانات، أو من المجلد للملفات القديمة */
  async content(id: string) {
    const doc = await this.repo.findWithData(id);
    if (!doc) throw new NotFoundException('errors.notFound');
    if (doc.data) return { buffer: Buffer.from(doc.data), doc };
    const path = join(UPLOAD_DIR, doc.fileName);
    if (!existsSync(path)) throw new NotFoundException('errors.notFound');
    return { buffer: await readFile(path), doc };
  }

  async remove(id: string, meta: RequestMeta) {
    const doc = await this.repo.findById(id);
    if (!doc) throw new NotFoundException('errors.notFound');
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'document', id, doc, null, doc.originalName);
    return { ok: true };
  }

  async restore(id: string, meta: RequestMeta) {
    const doc = await this.repo.restore(id);
    await this.audit.log(meta, 'RESTORE', 'document', id, null, doc, doc.originalName);
    return doc;
  }
}
