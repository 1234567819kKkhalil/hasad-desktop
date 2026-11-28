import { Module } from '@nestjs/common';
import { MartyrsModule } from '../martyrs/martyrs.module.js';
import { WidowsController } from './widows.controller.js';
import { WidowsRepository } from './widows.repository.js';
import { WidowsService } from './widows.service.js';

@Module({
  imports: [MartyrsModule],
  controllers: [WidowsController],
  providers: [WidowsRepository, WidowsService],
})
export class WidowsModule {}
