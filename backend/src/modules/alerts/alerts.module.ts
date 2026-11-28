import { Module } from '@nestjs/common';
import { MartyrsModule } from '../martyrs/martyrs.module.js';
import { StatsModule } from '../stats/stats.module.js';
import { BackupsModule } from '../backups/backups.module.js';
import { AlertsController } from './alerts.controller.js';
import { AlertsRepository } from './alerts.repository.js';
import { AlertsService } from './alerts.service.js';

@Module({
  imports: [MartyrsModule, StatsModule, BackupsModule],
  controllers: [AlertsController],
  providers: [AlertsRepository, AlertsService],
})
export class AlertsModule {}
