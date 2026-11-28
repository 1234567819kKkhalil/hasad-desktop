import { Module } from '@nestjs/common';
import { MartyrsModule } from '../martyrs/martyrs.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { BenefitsController, FamilyReportController } from './benefits.controller.js';
import { BenefitsRepository } from './benefits.repository.js';
import { BenefitsService } from './benefits.service.js';

@Module({
  imports: [MartyrsModule, LookupsModule],
  controllers: [BenefitsController, FamilyReportController],
  providers: [BenefitsRepository, BenefitsService],
  exports: [BenefitsService],
})
export class BenefitsModule {}
