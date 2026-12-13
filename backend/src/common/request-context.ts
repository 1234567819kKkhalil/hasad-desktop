import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** بيانات الطلب الحالي (مين المستخدم) متاحة بأي مكان، مثلاً لطباعة رمز الموظف على ملفات الـ PDF */
export interface RequestContext {
  user?: { id: string; username: string; fullName: string; code?: string | null };
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function requestContextMiddleware(_req: Request, _res: Response, next: NextFunction) {
  requestContext.run({}, next);
}

export function currentUser() {
  return requestContext.getStore()?.user;
}
