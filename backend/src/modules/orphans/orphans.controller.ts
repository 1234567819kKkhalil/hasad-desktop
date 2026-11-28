import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { SaveOrphanDto } from './orphans.dto.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { MartyrListQuery } from '../martyrs/martyrs.dto.js';
import { OrphansService, type OrphanQuery } from './orphans.service.js';

@ApiTags('orphans')
@ApiBearerAuth()
@Controller('orphans')
export class OrphansController {
  constructor(private readonly orphans: OrphansService) {}

  @Get('summary')
  @RequirePermission('orphans', 'view')
  summary() {
    return this.orphans.summary();
  }

  @Get('families')
  @RequirePermission('orphans', 'view')
  families(@Query() q: MartyrListQuery) {
    return this.orphans.families(q);
  }

  @Get('families/:martyrId')
  @RequirePermission('orphans', 'view')
  family(@Param('martyrId', ParseUUIDPipe) id: string) {
    return this.orphans.family(id);
  }

  @Get()
  @RequirePermission('orphans', 'view')
  list(@Query() q: OrphanQuery) {
    return this.orphans.list(q);
  }

  @Get('export')
  @RequirePermission('orphans', 'export')
  async export(@Query() q: OrphanQuery, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.orphans.export(q, q.format ?? 'xlsx', meta));
  }

  @Post()
  @RequirePermission('orphans', 'update')
  save(@Body() dto: SaveOrphanDto, @ReqMeta() meta: RequestMeta) {
    return this.orphans.save(dto, meta);
  }

  @Delete(':id')
  @RequirePermission('orphans', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.orphans.remove(id, meta);
  }
}
