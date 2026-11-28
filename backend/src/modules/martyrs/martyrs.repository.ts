import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Martyr } from '../../generated/prisma/client.js';

export interface FamilyMemberRow {
  id?: string;
  [key: string]: unknown;
}

const ALIVE = { where: { deletedAt: null } } as const;

export const FAMILY_INCLUDE = {
  wives: { ...ALIVE, orderBy: { createdAt: 'asc' } },
  children: { ...ALIVE, orderBy: { birthDate: 'asc' } },
  documents: { ...ALIVE, orderBy: { createdAt: 'asc' } },
} as const;

export const LIST_INCLUDE = {
  _count: {
    select: {
      children: ALIVE,
      wives: ALIVE,
      documents: ALIVE,
      benefits: ALIVE,
    },
  },
} as const;

/**
 * مستودع "ملف الأسرة": الشهيد مع زوجاته وأبنائه (Aggregate واحد).
 */
@Injectable()
export class MartyrsRepository extends BaseRepository<Martyr> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.martyr as unknown as ModelDelegate;
  }

  findByNationalId(nationalId: string, excludeId?: string) {
    return this.prisma.martyr.findFirst({
      where: { nationalId, ...(excludeId ? { id: { not: excludeId } } : {}) },
    });
  }

  /** إنشاء الشهيد مع زوجاته وأبنائه في عملية واحدة */
  createFamily(
    martyr: Record<string, unknown>,
    wives: FamilyMemberRow[],
    children: FamilyMemberRow[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const m = await tx.martyr.create({ data: martyr as never });
      if (wives.length)
        await tx.wife.createMany({ data: wives.map((w) => ({ ...w, martyrId: m.id })) as never });
      if (children.length)
        await tx.child.createMany({ data: children.map((c) => ({ ...c, martyrId: m.id })) as never });
      return tx.martyr.findUniqueOrThrow({ where: { id: m.id }, include: FAMILY_INCLUDE as never });
    });
  }

  /** تحديث الشهيد ومزامنة القوائم: تعديل الموجود، إضافة الجديد، وحذف ناعم للي انشال */
  updateFamily(
    id: string,
    martyr: Record<string, unknown>,
    wives: FamilyMemberRow[] | undefined,
    children: FamilyMemberRow[] | undefined,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.martyr.update({ where: { id }, data: martyr as never });
      const now = new Date();

      if (wives) {
        const keep = wives.filter((w) => w.id).map((w) => w.id as string);
        await tx.wife.updateMany({
          where: { martyrId: id, deletedAt: null, id: { notIn: keep } },
          data: { deletedAt: now },
        });
        for (const w of wives) {
          const { id: wid, ...data } = w;
          if (wid)
            await tx.wife.upsert({
              where: { id: wid },
              update: { ...data, deletedAt: null } as never,
              create: { ...data, id: wid, martyrId: id } as never,
            });
          else await tx.wife.create({ data: { ...data, martyrId: id } as never });
        }
      }

      if (children) {
        const keep = children.filter((c) => c.id).map((c) => c.id as string);
        await tx.child.updateMany({
          where: { martyrId: id, deletedAt: null, id: { notIn: keep } },
          data: { deletedAt: now },
        });
        for (const c of children) {
          const { id: cid, ...data } = c;
          if (cid)
            await tx.child.upsert({
              where: { id: cid },
              update: { ...data, deletedAt: null } as never,
              create: { ...data, id: cid, martyrId: id } as never,
            });
          else await tx.child.create({ data: { ...data, martyrId: id } as never });
        }
      }
      return tx.martyr.findUniqueOrThrow({ where: { id }, include: FAMILY_INCLUDE as never });
    });
  }

  /** حذف ناعم للأسرة كاملة */
  softDeleteFamily(id: string) {
    const now = new Date();
    return this.prisma.$transaction([
      this.prisma.martyr.update({ where: { id }, data: { deletedAt: now } }),
    ]);
  }

  findFamily(id: string, withDeleted = false) {
    return this.prisma.martyr.findFirst({
      where: { id, ...(withDeleted ? {} : { deletedAt: null }) },
      include: FAMILY_INCLUDE as never,
    });
  }

  /** إحصاء الأيتام (أبناء شهداء غير محذوفين) */
  countOrphans(): Promise<number> {
    return this.prisma.child.count({ where: { deletedAt: null, martyr: { deletedAt: null } } });
  }

  /** للتصدير والتقارير: كل الشهداء مع أعداد الأبناء */
  findForExport(where: Record<string, unknown>, orderBy: unknown) {
    return this.prisma.martyr.findMany({
      where: { ...where, deletedAt: null } as never,
      include: { ...LIST_INCLUDE, wives: ALIVE } as never,
      orderBy: orderBy as never,
    });
  }

  /** أرقام هوية الزوجات والأبناء لفحص التكرار عبر الأسر */
  findMemberByNationalId(nationalId: string, excludeMartyrId?: string) {
    const notThis = excludeMartyrId ? { martyrId: { not: excludeMartyrId } } : {};
    return Promise.all([
      this.prisma.wife.findFirst({ where: { nationalId, deletedAt: null, ...notThis }, include: { martyr: true } }),
      this.prisma.child.findFirst({ where: { nationalId, deletedAt: null, ...notThis }, include: { martyr: true } }),
    ]);
  }
}
