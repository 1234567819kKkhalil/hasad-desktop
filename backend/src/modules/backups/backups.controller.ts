import { Controller, Get, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { BackupsService } from './backups.service.js';

@ApiTags('backups')
@ApiBearerAuth()
@Controller('backups')
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  @Get()
  @RequirePermission('backups', 'view')
  async list() {
    return { health: await this.backups.health(), items: await this.backups.list() };
  }

  @Post()
  @RequirePermission('backups', 'create')
  create(@ReqMeta() meta: RequestMeta) {
    return this.backups.run('MANUAL', meta);
  }

  @Get(':id/download')
  @RequirePermission('backups', 'export')
  async download(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, rec } = await this.backups.content(id);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(rec.fileName)}`);
    res.end(buffer);
  }

  @Post(':id/restore')
  @RequirePermission('backups', 'update')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.backups.restoreFromRecord(id, meta);
  }

  @Post('restore-upload')
  @RequirePermission('backups', 'update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } }))
  restoreUpload(@UploadedFile() file: Express.Multer.File, @ReqMeta() meta: RequestMeta) {
    if (!file) throw new BadRequestException('errors.backupInvalid');
    return this.backups.restoreBuffer(file.buffer, file.originalname, meta);
  }
}
