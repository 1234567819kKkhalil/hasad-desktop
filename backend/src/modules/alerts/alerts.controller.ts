import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/auth/decorators.js';
import { AlertsService } from './alerts.service.js';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  @RequirePermission('alerts', 'view')
  all(@Query('staleDays') staleDays?: string, @Query('nearAdultDays') nearAdultDays?: string) {
    return this.alerts.all({
      staleDays: Number(staleDays) || undefined,
      nearAdultDays: Number(nearAdultDays) || undefined,
    });
  }

  @Get('count')
  @RequirePermission('alerts', 'view')
  count() {
    return this.alerts.count();
  }
}
