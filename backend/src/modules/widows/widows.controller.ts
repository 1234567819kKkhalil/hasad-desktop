import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { SaveWidowDto, WidowListQuery } from './widows.dto.js';
import { WidowsService } from './widows.service.js';

@ApiTags('widows')
@ApiBearerAuth()
@Controller('widows')
export class WidowsController {
  constructor(private readonly widows: WidowsService) {}

  @Get('summary')
  @RequirePermission('widows', 'view')
  summary() {
    return this.widows.summary();
  }

  @Get()
  @RequirePermission('widows', 'view')
  list(@Query() q: WidowListQuery) {
    return this.widows.list(q);
  }

  @Get('export')
  @RequirePermission('widows', 'export')
  async export(@Query() q: WidowListQuery, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.widows.export(q, q.format ?? 'xlsx', meta));
  }

  @Get(':id')
  @RequirePermission('widows', 'view')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.widows.get(id);
  }

  @Post()
  @RequirePermission('widows', 'create')
  save(@Body() dto: SaveWidowDto, @ReqMeta() meta: RequestMeta) {
    return this.widows.save(dto, meta);
  }

  @Delete(':id')
  @RequirePermission('widows', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.widows.remove(id, meta);
  }
}
