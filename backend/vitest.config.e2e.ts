import { defineConfig } from 'vitest/config';

/**
 * اختبارات التكامل: السيرفر الحقيقي (dist) + قاعدة Postgres حقيقية منفصلة (hasad_test).
 * بالتسلسل عشان كلها على نفس القاعدة.
 */
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/helpers/global-setup.ts'],
    setupFiles: ['test/helpers/test-env.ts'],
    fileParallelism: false,
    pool: 'forks',
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
