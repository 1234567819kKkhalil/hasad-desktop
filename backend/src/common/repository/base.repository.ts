/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FindManyOptions {
  where?: Record<string, any>;
  include?: Record<string, any>;
  select?: Record<string, any>;
  orderBy?: any;
  page?: number;
  pageSize?: number;
  withDeleted?: boolean;
  onlyDeleted?: boolean;
}

/** الحد الأدنى من دوال Prisma اللي بيحتاجها الـ BaseRepository */
export interface ModelDelegate {
  findFirst(args?: any): Promise<any>;
  findMany(args?: any): Promise<any[]>;
  count(args?: any): Promise<number>;
  create(args: any): Promise<any>;
  createMany(args: any): Promise<any>;
  update(args: any): Promise<any>;
  updateMany(args: any): Promise<any>;
}

export const MAX_PAGE_SIZE = 200;

/**
 * مستودع أساسي مشترك: CRUD، حذف ناعم، استرجاع، وتقسيم صفحات.
 * كل Repository يورث منه ويحدد الجدول اللي بيشتغل عليه.
 * Prisma مسموح استخدامه فقط داخل الـ Repositories.
 */
export abstract class BaseRepository<T extends { id: string }> {
  protected abstract get model(): ModelDelegate;

  /** الجداول اللي ما فيها deletedAt (مثل السجلات) بتغير هاد لـ false */
  protected readonly softDeletable: boolean = true;

  protected scope(
    where: Record<string, any> = {},
    withDeleted = false,
    onlyDeleted = false,
  ): Record<string, any> {
    if (!this.softDeletable || withDeleted) return where;
    if (onlyDeleted) return { ...where, deletedAt: { not: null } };
    return { ...where, deletedAt: null };
  }

  findById(
    id: string,
    include?: Record<string, any>,
    withDeleted = false,
  ): Promise<T | null> {
    return this.model.findFirst({
      where: this.scope({ id }, withDeleted),
      ...(include ? { include } : {}),
    });
  }

  findOne(
    where: Record<string, any>,
    include?: Record<string, any>,
    withDeleted = false,
  ): Promise<T | null> {
    return this.model.findFirst({
      where: this.scope(where, withDeleted),
      ...(include ? { include } : {}),
    });
  }

  findAll(opts: FindManyOptions = {}): Promise<T[]> {
    return this.model.findMany({
      where: this.scope(opts.where, opts.withDeleted, opts.onlyDeleted),
      ...(opts.include ? { include: opts.include } : {}),
      ...(opts.select ? { select: opts.select } : {}),
      orderBy: opts.orderBy ?? { createdAt: 'desc' },
    });
  }

  async findPaged(opts: FindManyOptions = {}): Promise<Paged<T>> {
    const page = Math.max(1, Number(opts.page) || 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number(opts.pageSize) || 20),
    );
    const where = this.scope(opts.where, opts.withDeleted, opts.onlyDeleted);
    const [items, total] = await Promise.all([
      this.model.findMany({
        where,
        ...(opts.include ? { include: opts.include } : {}),
        ...(opts.select ? { select: opts.select } : {}),
        orderBy: opts.orderBy ?? { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.model.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  count(where: Record<string, any> = {}, withDeleted = false): Promise<number> {
    return this.model.count({ where: this.scope(where, withDeleted) });
  }

  create(data: Record<string, any>, include?: Record<string, any>): Promise<T> {
    return this.model.create({ data, ...(include ? { include } : {}) });
  }

  createMany(data: Record<string, any>[]): Promise<{ count: number }> {
    return this.model.createMany({ data });
  }

  update(
    id: string,
    data: Record<string, any>,
    include?: Record<string, any>,
  ): Promise<T> {
    return this.model.update({
      where: { id },
      data,
      ...(include ? { include } : {}),
    });
  }

  softDelete(id: string): Promise<T> {
    return this.model.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  softDeleteMany(where: Record<string, any>): Promise<{ count: number }> {
    return this.model.updateMany({
      where: { ...where, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  restore(id: string): Promise<T> {
    return this.model.update({ where: { id }, data: { deletedAt: null } });
  }
}
