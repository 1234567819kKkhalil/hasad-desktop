import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/auth/decorators.js';
import { StatsService, type Period } from './stats.service.js';

@ApiTags('stats')
@ApiBearerAuth()
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  @RequirePermission('stats', 'view')
  dashboard(
    @Query('period') period: Period = 'month',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('staleDays') staleDays?: string,
  ) {
    return this.stats.dashboard(period, from, to, Math.max(7, Number(staleDays) || 90));
  }
}
