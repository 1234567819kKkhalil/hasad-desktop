import { Module } from '@nestjs/common';
import { MartyrsModule } from '../martyrs/martyrs.module.js';
import { OrphansController } from './orphans.controller.js';
import { OrphansRepository } from './orphans.repository.js';
import { OrphansService } from './orphans.service.js';

@Module({
  imports: [MartyrsModule],
  controllers: [OrphansController],
  providers: [OrphansRepository, OrphansService],
})
export class OrphansModule {}
