import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { User } from '../../generated/prisma/client.js';

@Injectable()
export class UsersRepository extends BaseRepository<User> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.user as unknown as ModelDelegate;
  }

  findByUsername(username: string): Promise<User | null> {
    return this.findOne({ username: username.trim().toLowerCase() });
  }

  countActiveAdmins(excludeId?: string): Promise<number> {
    return this.count({
      isAdmin: true,
      isActive: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    });
  }
}
