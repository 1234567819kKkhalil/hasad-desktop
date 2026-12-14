import { BadRequestException, Controller, Get, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { sendFile } from '../../common/utils/send-file.js';
import { SyncService } from './sync.service.js';

@ApiTags('sync')
@ApiBearerAuth()
@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Get('status')
  @RequirePermission('sync', 'view')
  status() {
    return this.sync.status();
  }

  /** الموظف: تصدير حزمة للفلاشة */
  @Get('export')
  @RequirePermission('sync', 'view')
  async export(@Query('mode') mode: string | undefined, @ReqMeta() meta: RequestMeta, @Res() res: Response) {
    sendFile(res, await this.sync.export(mode === 'all' ? 'all' : 'changes', meta));
  }

  /** الأدمن: استيراد حزمة موظف */
  @Post('import')
  @RequirePermission('sync', 'create')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 * 1024 } }))
  import(@UploadedFile() file: Express.Multer.File, @ReqMeta() meta: RequestMeta) {
    if (!file) throw new BadRequestException('errors.syncInvalid');
    return this.sync.import(file.buffer, Buffer.from(file.originalname, 'latin1').toString('utf8'), meta);
  }
}
