import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthUser } from '../../common/auth/permissions.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(username: string, password: string, ip?: string) {
    const u = await this.users.verifyCredentials(username, password);
    if (!u) {
      await this.audit.log({ ip }, 'LOGIN_FAILED', 'auth', null, null, { username }, username);
      throw new UnauthorizedException('errors.badCredentials');
    }
    if (!u.isActive) throw new UnauthorizedException('errors.userInactive');
    await this.users.markLogin(u.id);
    const user = (await this.users.getAuthUser(u.id))!;
    await this.audit.log({ user, ip }, 'LOGIN', 'auth', u.id, null, null, u.fullName);
    return { accessToken: await this.jwt.signAsync({ sub: u.id }), user };
  }

  async refresh(user: AuthUser) {
    return { accessToken: await this.jwt.signAsync({ sub: user.id }), user };
  }
}
