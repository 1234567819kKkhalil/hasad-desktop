import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { requestContextMiddleware } from './common/request-context.js';

/** إعداد التطبيق (يُستخدم بالدسكتوب، وبالتشغيل المحلي للتطوير، وبالاختبارات) */
export async function createApp(): Promise<NestExpressApplication> {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set (32+ characters)');
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: true,
    abortOnError: false,
    logger: process.env.NODE_ENV === 'test' ? ['error'] : undefined,
  });
  app.set('trust proxy', 1);
  app.use(requestContextMiddleware);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));

  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:4173')
    .split(',')
    .map((o) => o.trim());
  app.enableCors({ origin: origins, credentials: true, exposedHeaders: ['Content-Disposition'] });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // توثيق الـ API (للتطوير فقط، مش داخل البرنامج المثبّت)
  if (!process.env.HASAD_DESKTOP && process.env.NODE_ENV !== 'test') {
    const swagger = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Hasad API - نظام حصاد')
        .setDescription('إدارة ملفات أسر الشهداء')
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, swagger);
  }

  // تقديم الواجهة المبنية (production) من نفس السيرفر إن وجدت (على الجهاز فقط)
  const web = process.env.WEB_DIST ?? join(process.cwd(), '..', 'frontend', 'dist');
  if (existsSync(web)) {
    app.useStaticAssets(web);
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) return res.sendFile(join(web, 'index.html'));
      next();
    });
  }
  return app;
}
