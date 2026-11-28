import type { IncomingMessage, ServerResponse } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './app.factory.js';

/** نقطة الدخول على Vercel: التطبيق بيتجهّز مرة وحدة وبيضل جاهز للطلبات التالية */
let ready: Promise<NestExpressApplication> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  ready ??= createApp().then(async (app) => {
    await app.init();
    return app;
  });
  let app: NestExpressApplication;
  try {
    app = await ready;
  } catch (e) {
    ready = null;
    console.error('Hasad startup failed:', e);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ statusCode: 500, code: 'STARTUP', message: 'تعذّر تشغيل السيرفر' }));
    return;
  }
  const express = app.getHttpAdapter().getInstance() as (req: IncomingMessage, res: ServerResponse) => void;
  express(req, res);
}
