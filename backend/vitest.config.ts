import { defineConfig } from 'vitest/config';

/** اختبارات الوحدات: منطق صافي بدون قاعدة بيانات (سريعة) */
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
  },
});
