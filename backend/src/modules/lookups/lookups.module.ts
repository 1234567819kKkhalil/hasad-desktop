import { Module } from '@nestjs/common';
import { LookupsController } from './lookups.controller.js';
import { BenefitTypesRepository, DonorsRepository } from './lookups.repository.js';
import { LookupsService } from './lookups.service.js';

@Module({
  controllers: [LookupsController],
  providers: [BenefitTypesRepository, DonorsRepository, LookupsService],
  exports: [LookupsService],
})
export class LookupsModule {}
