import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ADMIN_ONLY, IS_PUBLIC, PERMISSION } from './decorators.js';
import { can, exportActionFor, type Action, type AuthUser, type Section } from './permissions.js';
import { requestContext } from '../request-context.js';
import { UsersService } from '../../modules/users/users.service.js';

/**
 * حارس عام: يتحقق من التوكن، يحمّل المستخدم من القاعدة (عشان أي تغيير بالصلاحيات يطبّق فوراً)،
 * ثم يتحقق من الصلاحية المطلوبة على مستوى (القسم + الإجراء).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ')
      ? header.slice(7)
      : (req.query?.token as string | undefined);
    if (!token) throw new UnauthorizedException('errors.unauthorized');

    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('errors.sessionExpired');
    }
    const user: AuthUser | null = await this.users.getAuthUser(payload.sub);
    if (!user) throw new UnauthorizedException('errors.unauthorized');
    req.user = user;

    if (this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY, targets) && !user.isAdmin)
      throw new ForbiddenException('errors.forbidden');

    const perm = this.reflector.getAllAndOverride<{ section: Section; action: Action }>(
      PERMISSION,
      targets,
    );
    if (perm) {
      // التصدير: Excel بيحتاج صلاحية Excel، وPDF/Word بيحتاج صلاحية PDF
      const action = perm.action === 'export' ? exportActionFor(req.query?.format) : perm.action;
      if (!can(user, perm.section, action)) throw new ForbiddenException('errors.forbidden');
    }
    const store = requestContext.getStore();
    if (store) store.user = { id: user.id, username: user.username, fullName: user.fullName, code: user.code };
    return true;
  }
}
