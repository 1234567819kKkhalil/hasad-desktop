import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { BenefitListQuery, BulkBenefitDto, SaveBenefitDto } from './benefits.dto.js';
import { BenefitsService } from './benefits.service.js';

@ApiTags('benefits')
@ApiBearerAuth()
@Controller('benefits')
export class BenefitsController {
  constructor(private readonly benefits: BenefitsService) {}

  @Get()
  @RequirePermission('benefits', 'view')
  list(@Query() q: BenefitListQuery) {
    return this.benefits.list(q);
  }

  @Get('export')
  @RequirePermission('benefits', 'export')
  async export(@Query() q: BenefitListQuery, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.benefits.export(q, q.format ?? 'xlsx', meta));
  }

  @Get('batches')
  @RequirePermission('benefits', 'view')
  batches() {
    return this.benefits.batches();
  }

  @Delete('batches/:batchId')
  @RequirePermission('benefits', 'delete')
  removeBatch(@Param('batchId', ParseUUIDPipe) batchId: string, @ReqMeta() meta: RequestMeta) {
    return this.benefits.removeBatch(batchId, meta);
  }

  @Get(':id')
  @RequirePermission('benefits', 'view')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.benefits.get(id);
  }

  @Post()
  @RequirePermission('benefits', 'create')
  create(@Body() dto: SaveBenefitDto, @ReqMeta() meta: RequestMeta) {
    return this.benefits.create(dto, meta);
  }

  @Post('bulk')
  @RequirePermission('benefits', 'create')
  bulk(@Body() dto: BulkBenefitDto, @ReqMeta() meta: RequestMeta) {
    return this.benefits.bulk(dto, meta);
  }

  @Put(':id')
  @RequirePermission('benefits', 'update')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveBenefitDto, @ReqMeta() meta: RequestMeta) {
    return this.benefits.update(id, dto, meta);
  }

  @Delete(':id')
  @RequirePermission('benefits', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.benefits.remove(id, meta);
  }

  @Post(':id/restore')
  @RequirePermission('benefits', 'delete')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.benefits.restore(id, meta);
  }
}

/** تقرير ملف الأسرة الكامل بكبسة زر (يجمع بيانات الشهيد والاستفادات) */
@ApiTags('martyrs')
@ApiBearerAuth()
@Controller('martyrs')
export class FamilyReportController {
  constructor(private readonly benefits: BenefitsService) {}

  @Get(':id/report')
  @RequirePermission('martyrs', 'export')
  async report(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('format') format: 'pdf' | 'doc' = 'pdf',
    @ReqMeta() meta: RequestMeta,
    @Res() res: Response,
  ) {
    sendFile(res, await this.benefits.familyReport(id, format === 'doc' ? 'doc' : 'pdf', meta));
  }
}
