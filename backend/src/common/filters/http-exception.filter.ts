import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { tr } from '../i18n/messages.js';

/** شكل موحّد للأخطاء + ترجمة الرسالة حسب Accept-Language */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const lang = String(req.headers['accept-language'] ?? 'ar').startsWith('en') ? 'en' : 'ar';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let key = 'errors.server';
    let details: string[] | undefined;

    const prismaCode = (exception as { code?: string })?.code;
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as string | { message?: string | string[] };
      const msg = typeof body === 'string' ? body : body.message;
      if (Array.isArray(msg)) {
        key = 'errors.validation';
        details = msg;
      } else if (msg) key = msg;
      if (status === 429) key = 'errors.tooManyRequests';
    } else if (prismaCode === 'P2002') {
      status = HttpStatus.CONFLICT;
      const target = JSON.stringify((exception as { meta?: unknown }).meta ?? '');
      key = target.includes('national') ? 'errors.duplicateNationalId' : 'errors.duplicateName';
    } else if (prismaCode === 'P2025') {
      status = HttpStatus.NOT_FOUND;
      key = 'errors.notFound';
    } else if (prismaCode === 'P2003') {
      status = HttpStatus.CONFLICT;
      key = 'errors.inUse';
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    res.status(status).json({
      statusCode: status,
      code: key,
      message: tr(key, lang),
      details,
    });
  }
}
