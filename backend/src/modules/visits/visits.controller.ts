import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { SaveVisitDto, VisitListQuery } from './visits.dto.js';
import { VisitsService } from './visits.service.js';

@ApiTags('visits')
@ApiBearerAuth()
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get('summary')
  @RequirePermission('visits', 'view')
  summary() {
    return this.visits.summary();
  }

  @Get()
  @RequirePermission('visits', 'view')
  list(@Query() q: VisitListQuery) {
    return this.visits.list(q);
  }

  @Get('export')
  @RequirePermission('visits', 'export')
  async export(@Query() q: VisitListQuery, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.visits.export(q, q.format ?? 'xlsx', meta));
  }

  @Post()
  @RequirePermission('visits', 'create')
  save(@Body() dto: SaveVisitDto, @ReqMeta() meta: RequestMeta) {
    return this.visits.save(dto, meta);
  }

  @Delete(':id')
  @RequirePermission('visits', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.visits.remove(id, meta);
  }

  @Post(':id/restore')
  @RequirePermission('visits', 'delete')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.visits.restore(id, meta);
  }
}
