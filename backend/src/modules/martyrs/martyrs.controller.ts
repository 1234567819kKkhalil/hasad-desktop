import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { MartyrListQuery, SaveMartyrDto, UploadDocumentDto } from './martyrs.dto.js';
import { MartyrsService } from './martyrs.service.js';
import { DocumentsService } from './documents.service.js';

const storage = memoryStorage();

@ApiTags('martyrs')
@ApiBearerAuth()
@Controller('martyrs')
export class MartyrsController {
  constructor(
    private readonly martyrs: MartyrsService,
    private readonly documents: DocumentsService,
  ) {}

  @Get()
  @RequirePermission('martyrs', 'view')
  list(@Query() q: MartyrListQuery) {
    return this.martyrs.list(q);
  }

  @Get('export')
  @RequirePermission('martyrs', 'export')
  async export(@Query() q: MartyrListQuery, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.martyrs.export(q, q.format ?? 'xlsx', meta));
  }

  @Get('check-id/:nationalId')
  @RequirePermission('martyrs', 'view')
  checkId(@Param('nationalId') nationalId: string, @Query('exclude') exclude?: string) {
    return this.martyrs.checkNationalId(nationalId, exclude);
  }

  @Get(':id')
  @RequirePermission('martyrs', 'view')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.martyrs.getFile(id);
  }

  @Get(':id/members')
  @RequirePermission('martyrs', 'view')
  members(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.martyrs.members(id, meta.lang);
  }

  @Post()
  @RequirePermission('martyrs', 'create')
  create(@Body() dto: SaveMartyrDto, @ReqMeta() meta: RequestMeta) {
    return this.martyrs.create(dto, meta);
  }

  @Put(':id')
  @RequirePermission('martyrs', 'update')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveMartyrDto, @ReqMeta() meta: RequestMeta) {
    return this.martyrs.update(id, dto, meta);
  }

  @Delete(':id')
  @RequirePermission('martyrs', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.martyrs.remove(id, meta);
  }

  @Post(':id/restore')
  @RequirePermission('martyrs', 'delete')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.martyrs.restore(id, meta);
  }

  // ───── الأوراق الثبوتية ─────

  @Get(':id/documents')
  @RequirePermission('martyrs', 'view')
  docs(@Param('id', ParseUUIDPipe) id: string) {
    return this.documents.list(id);
  }

  @Post(':id/documents')
  @RequirePermission('martyrs', 'update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage, limits: { fileSize: process.env.VERCEL ? 4_400_000 : 15 * 1024 * 1024 } }))
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.documents.upload(id, file, dto, meta);
  }
}

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /** يدعم ?token= عشان الصور تنعرض مباشرة بـ <img> */
  @Get(':id/file')
  @RequirePermission('martyrs', 'view')
  async file(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, doc } = await this.documents.content(id);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.originalName)}`);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(buffer);
  }

  @Delete(':id')
  @RequirePermission('martyrs', 'update')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.documents.remove(id, meta);
  }

  @Post(':id/restore')
  @RequirePermission('martyrs', 'update')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.documents.restore(id, meta);
  }
}
