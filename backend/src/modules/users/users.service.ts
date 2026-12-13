import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { UsersRepository } from './users.repository.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../../common/auth/decorators.js';
import {
  PERMISSION_TEMPLATES,
  sanitizePermissions,
  type AuthUser,
  type PermissionMap,
} from '../../common/auth/permissions.js';
import type { CreateUserDto, UpdateUserDto } from './users.dto.js';
import type { User } from '../../generated/prisma/client.js';

export type PublicUser = Omit<User, 'passwordHash'>;

function toPublic(u: User): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...rest } = u;
  return rest;
}

@Injectable()
export class UsersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsersService.name);
  constructor(
    private readonly repo: UsersRepository,
    private readonly audit: AuditService,
  ) {}

  /** إنشاء حساب المدير الأول إذا القاعدة فاضية */
  async onApplicationBootstrap(): Promise<void> {
    if ((await this.repo.count({}, true)) > 0) return;
    const username = process.env.ADMIN_USERNAME ?? 'admin';
    const password = process.env.ADMIN_PASSWORD ?? 'Hasad@2026';
    try {
      await this.repo.create({
        username,
        fullName: 'مدير النظام',
        passwordHash: await bcrypt.hash(password, 12),
        isAdmin: true,
        permissions: {},
      });
      this.logger.log(`Seeded admin account "${username}"`);
    } catch {
      // أونلاين ممكن نسختين من السيرفر يشتغلوا بنفس اللحظة، والثانية بتلاقي الحساب موجود
    }
  }

  async getAuthUser(id: string): Promise<AuthUser | null> {
    const u = await this.repo.findById(id);
    if (!u || !u.isActive) return null;
    return {
      id: u.id,
      username: u.username,
      code: u.code ?? null,
      fullName: u.fullName,
      isAdmin: u.isAdmin,
      // الصلاحيات القديمة ("export") بتتحوّل لـ Excel + PDF
      permissions: sanitizePermissions(u.permissions),
    };
  }

  /** رمز الموظف: حروف إنجليزية وأرقام، بدون تكرار (حتى مع الموظفين المحذوفين) */
  private async checkCode(code: string | undefined | null, exceptId?: string): Promise<string | null> {
    const c = code?.trim().toUpperCase() || null;
    if (!c) return null;
    const other = await this.repo.findOne({ code: c }, undefined, true);
    if (other && other.id !== exceptId) throw new ConflictException('errors.duplicateCode');
    return c;
  }

  /** للتحقق المباشر من الواجهة وانت بتكتب الرمز */
  async isCodeTaken(code: string, exceptId?: string) {
    const c = code.trim().toUpperCase();
    const other = await this.repo.findOne({ code: c }, undefined, true);
    return { taken: !!other && other.id !== exceptId, owner: other && other.id !== exceptId ? other.fullName : null };
  }

  /** يرجع المستخدم إذا البيانات صحيحة، وإلا null */
  async verifyCredentials(username: string, password: string): Promise<User | null> {
    const u = await this.repo.findByUsername(username);
    if (!u) return null;
    return (await bcrypt.compare(password, u.passwordHash)) ? u : null;
  }

  async markLogin(id: string): Promise<void> {
    await this.repo.update(id, { lastLoginAt: new Date() });
  }

  async list(q: { q?: string; page?: number; pageSize?: number; deleted?: boolean }) {
    const where: Record<string, unknown> = {};
    if (q.q) {
      where.OR = [
        { username: { contains: q.q, mode: 'insensitive' } },
        { fullName: { contains: q.q, mode: 'insensitive' } },
        { code: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const res = await this.repo.findPaged({
      where,
      page: q.page,
      pageSize: q.pageSize,
      onlyDeleted: !!q.deleted,
    });
    return { ...res, items: res.items.map(toPublic) };
  }

  async get(id: string): Promise<PublicUser> {
    const u = await this.repo.findById(id);
    if (!u) throw new NotFoundException('errors.notFound');
    return toPublic(u);
  }

  templates() {
    return PERMISSION_TEMPLATES;
  }

  async create(dto: CreateUserDto, meta: RequestMeta): Promise<PublicUser> {
    const username = dto.username.trim().toLowerCase();
    if (await this.repo.findOne({ username }, undefined, true))
      throw new ConflictException('errors.duplicateUsername');
    const code = await this.checkCode(dto.code);
    if (!code && !dto.isAdmin) throw new BadRequestException('errors.codeRequired');
    const u = await this.repo.create({
      username,
      code,
      fullName: dto.fullName.trim(),
      passwordHash: await bcrypt.hash(dto.password, 12),
      isAdmin: !!dto.isAdmin,
      isActive: dto.isActive ?? true,
      permissions: sanitizePermissions(dto.permissions),
    });
    const pub = toPublic(u);
    await this.audit.log(meta, 'CREATE', 'user', u.id, null, pub, u.fullName);
    return pub;
  }

  async update(id: string, dto: UpdateUserDto, meta: RequestMeta): Promise<PublicUser> {
    const before = await this.repo.findById(id);
    if (!before) throw new NotFoundException('errors.notFound');

    const losingAdmin =
      before.isAdmin &&
      ((dto.isAdmin === false) || dto.isActive === false);
    if (losingAdmin && (await this.repo.countActiveAdmins(id)) === 0)
      throw new BadRequestException('errors.lastAdmin');

    const data: Record<string, unknown> = {};
    if (dto.username && dto.username.trim().toLowerCase() !== before.username) {
      const username = dto.username.trim().toLowerCase();
      if (await this.repo.findOne({ username }, undefined, true))
        throw new ConflictException('errors.duplicateUsername');
      data.username = username;
    }
    if (dto.code !== undefined) {
      data.code = await this.checkCode(dto.code, id);
      if (!data.code && !(dto.isAdmin ?? before.isAdmin)) throw new BadRequestException('errors.codeRequired');
    }
    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.isAdmin !== undefined) data.isAdmin = dto.isAdmin;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.permissions !== undefined) data.permissions = sanitizePermissions(dto.permissions);
    if (dto.password) data.passwordHash = await bcrypt.hash(dto.password, 12);

    const u = await this.repo.update(id, data);
    await this.audit.log(meta, 'UPDATE', 'user', id, toPublic(before), toPublic(u), u.fullName);
    return toPublic(u);
  }

  async changeOwnPassword(id: string, current: string, next: string, meta: RequestMeta) {
    const u = await this.repo.findById(id);
    if (!u || !(await bcrypt.compare(current, u.passwordHash)))
      throw new BadRequestException('errors.badCredentials');
    await this.repo.update(id, { passwordHash: await bcrypt.hash(next, 12) });
    await this.audit.log(meta, 'UPDATE', 'user', id, null, null, 'تغيير كلمة المرور');
    return { ok: true };
  }

  async remove(id: string, meta: RequestMeta) {
    if (id === meta.user.id) throw new BadRequestException('errors.cannotDeleteSelf');
    const u = await this.repo.findById(id);
    if (!u) throw new NotFoundException('errors.notFound');
    if (u.isAdmin && (await this.repo.countActiveAdmins(id)) === 0)
      throw new BadRequestException('errors.lastAdmin');
    await this.repo.softDelete(id);
    await this.audit.log(meta, 'DELETE', 'user', id, toPublic(u), null, u.fullName);
    return { ok: true };
  }

  async restore(id: string, meta: RequestMeta) {
    const u = await this.repo.restore(id);
    await this.audit.log(meta, 'RESTORE', 'user', id, null, toPublic(u), u.fullName);
    return toPublic(u);
  }

  /** للنسخ الاحتياطي */
  async lookupNames(ids: string[]): Promise<Record<string, string>> {
    if (!ids.length) return {};
    const users = await this.repo.findAll({ where: { id: { in: ids } }, withDeleted: true });
    return Object.fromEntries(users.map((u) => [u.id, u.fullName]));
  }
}
