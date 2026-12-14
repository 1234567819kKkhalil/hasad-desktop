import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { deriveKey, openJson, sealJson } from './sealed-file.js';

const KEY = 'unit-test-backup-key-unit-test-backup-key';

describe('sealed files (.hsd backups / .hsy USB packages)', () => {
  beforeEach(() => {
    process.env.BACKUP_KEY = KEY;
  });

  it('round-trips data including Arabic text', () => {
    const k = deriveKey('sync');
    const value = { app: 'hasad-sync', name: 'محمد', n: [1, 2, 3] };
    const buf = sealJson('HSY1', k, value);
    expect(buf.subarray(0, 4).toString()).toBe('HSY1');
    expect(openJson('HSY1', k, buf)).toEqual(value);
  });

  it('rejects another file type, a damaged file, or the wrong key', () => {
    const k = deriveKey('sync');
    const buf = sealJson('HSY1', k, { a: 1 });
    expect(openJson('HSD1', k, buf)).toBeNull();
    const broken = Buffer.from(buf);
    broken[broken.length - 1] ^= 0xff;
    expect(openJson('HSY1', k, broken)).toBeNull();
    expect(openJson('HSY1', deriveKey(), buf)).toBeNull();
    expect(openJson('HSY1', k, Buffer.from('hello'))).toBeNull();
  });

  it('backup key and USB key are different', () => {
    expect(deriveKey().equals(deriveKey('sync'))).toBe(false);
  });

  it('refuses to work without a strong BACKUP_KEY', () => {
    process.env.BACKUP_KEY = 'short';
    expect(() => deriveKey()).toThrow();
  });

  it('still opens files made by the old format (compatibility)', () => {
    // نفس الكود اللي كان يكتب الملفات قبل إعادة التنظيم
    const legacyKey = createHash('sha256').update(`sync:${KEY}`).digest();
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', legacyKey, iv);
    const enc = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify({ old: true })))), c.final()]);
    const legacy = Buffer.concat([Buffer.from('HSY1'), iv, c.getAuthTag(), enc]);
    expect(openJson('HSY1', deriveKey('sync'), legacy)).toEqual({ old: true });
  });
});
