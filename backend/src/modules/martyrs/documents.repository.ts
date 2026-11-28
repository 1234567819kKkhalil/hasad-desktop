import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { Document } from '../../generated/prisma/client.js';

@Injectable()
export class DocumentsRepository extends BaseRepository<Document> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.document as unknown as ModelDelegate;
  }

  /** الملف مع محتواه (بما فيه المحذوف، عشان الأرشيف) */
  findWithData(id: string) {
    return this.prisma.document.findUnique({ where: { id }, omit: { data: false } });
  }
}
