import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Child } from '../../generated/prisma/client.js';

/** قراءة الأيتام (أبناء الشهداء) */
@Injectable()
export class OrphansRepository extends BaseRepository<Child> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.child as unknown as ModelDelegate;
  }

  static readonly INCLUDE = {
    martyr: { select: { id: true, fullName: true, nationalId: true, fileNumber: true, guardianName: true, guardianPhone: true, classification: true } },
    mother: { select: { id: true, fullName: true } },
  };

  groupByGender() {
    return this.prisma.child.groupBy({
      by: ['gender'],
      where: { deletedAt: null, martyr: { deletedAt: null } },
      _count: { _all: true },
    });
  }

  /** أرقام الأيتام اللي إلهم ورقة من نوع معيّن (شهادة ميلاد أو صورة) */
  async childIdsWithDocument(kind: 'BIRTH_CERT' | 'CHILD_PHOTO'): Promise<string[]> {
    const rows = await this.prisma.document.findMany({
      where: { kind, deletedAt: null, ownerId: { not: null } },
      select: { ownerId: true },
      distinct: ['ownerId'],
    });
    return rows.map((r) => r.ownerId!);
  }

  countFamiliesWithOrphans() {
    return this.prisma.martyr.count({
      where: { deletedAt: null, children: { some: { deletedAt: null } } },
    });
  }
}
