import { createApp } from './app.factory.js';

/** تشغيل السيرفر داخل تطبيق الدسكتوب (على الجهاز فقط، بدون إنترنت) */
export async function startServer(port: number): Promise<void> {
  const app = await createApp();
  await app.listen(port, '127.0.0.1');
}
