import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * صيغة الملفات المشفّرة المشتركة (النسخ الاحتياطي .hsd وحزم النقل .hsy):
 *   [4 بايت توقيع][12 بايت IV][16 بايت Tag][JSON مضغوط gzip ومشفّر AES-256-GCM]
 * لا تغيّر هالصيغة: الملفات القديمة لازم تضل تنقرأ.
 */

/** مفتاح التشفير من BACKUP_KEY. الـ scope بيفصل مفتاح النقل عن مفتاح النسخ الاحتياطي */
export function deriveKey(scope?: string): Buffer {
  const k = process.env.BACKUP_KEY;
  if (!k || k.length < 32) throw new Error('BACKUP_KEY must be set (32+ characters)');
  return createHash('sha256')
    .update(scope ? `${scope}:${k}` : k)
    .digest();
}

export function sealJson(magic: string, key: Buffer, value: unknown): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(value)))), c.final()]);
  return Buffer.concat([Buffer.from(magic), iv, c.getAuthTag(), enc]);
}

/** بيرجع null إذا الملف مش من نفس النوع، أو تالف، أو مشفّر بمفتاح ثاني */
export function openJson<T>(magic: string, key: Buffer, buf: Buffer): T | null {
  try {
    if (buf.length < 33 || !buf.subarray(0, 4).equals(Buffer.from(magic))) return null;
    const d = createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16));
    d.setAuthTag(buf.subarray(16, 32));
    const plain = Buffer.concat([d.update(buf.subarray(32)), d.final()]);
    return JSON.parse(gunzipSync(plain).toString('utf8')) as T;
  } catch {
    return null;
  }
}
