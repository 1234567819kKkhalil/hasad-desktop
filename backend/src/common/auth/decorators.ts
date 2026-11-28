import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Action, AuthUser, Section } from './permissions.js';

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSION = 'permission';
export const RequirePermission = (section: Section, action: Action) =>
  SetMetadata(PERMISSION, { section, action });

export const ADMIN_ONLY = 'adminOnly';
export const AdminOnly = () => SetMetadata(ADMIN_ONLY, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);

export interface RequestMeta {
  user: AuthUser;
  ip?: string;
  lang: 'ar' | 'en';
}

/** المستخدم + IP + اللغة، عشان سجل التدقيق والرسائل */
export const ReqMeta = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestMeta => {
    const req = ctx.switchToHttp().getRequest();
    const lang = String(req.headers['accept-language'] ?? 'ar').startsWith('en')
      ? 'en'
      : 'ar';
    return { user: req.user, ip: req.ip, lang };
  },
);
