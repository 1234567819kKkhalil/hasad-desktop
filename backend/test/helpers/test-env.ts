import { config } from 'dotenv';
import { join } from 'node:path';

/**
 * بيئة الاختبار: نفس إعدادات .env بس على قاعدة بيانات منفصلة (hasad_test)
 * عشان الاختبارات ما تلمس بيانات التطوير أبداً.
 */
export function testDatabaseUrl(): string {
  config({ path: join(import.meta.dirname, '..', '..', '.env'), quiet: true });
  const base = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL (or TEST_DATABASE_URL) is required for e2e tests');
  const u = new URL(base);
  if (!process.env.TEST_DATABASE_URL) u.pathname = '/hasad_test';
  return u.toString();
}

export function applyTestEnv(): void {
  process.env.DATABASE_URL = testDatabaseUrl();
  process.env.NODE_ENV = 'test';
  process.env.HASAD_DESKTOP = '1';
  process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-1234';
  process.env.BACKUP_KEY ??= 'test-backup-key-test-backup-key-123456';
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'Admin@12345';
  const tmp = process.env.HASAD_TEST_TMP ?? join(import.meta.dirname, '..', '..', '.test-tmp');
  process.env.BACKUP_DIR = join(tmp, 'backups');
  process.env.UPLOAD_DIR = join(tmp, 'uploads');
}

applyTestEnv();
