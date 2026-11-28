import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { BaseRepository, type ModelDelegate } from '../../common/repository/base.repository.js';
import type { BenefitType, Donor } from '../../generated/prisma/client.js';

@Injectable()
export class BenefitTypesRepository extends BaseRepository<BenefitType> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.benefitType as unknown as ModelDelegate;
  }
}

@Injectable()
export class DonorsRepository extends BaseRepository<Donor> {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  protected get model(): ModelDelegate {
    return this.prisma.donor as unknown as ModelDelegate;
  }
}
