import { Module } from '@nestjs/common';
import { SyncController } from './sync.controller.js';
import { SyncService } from './sync.service.js';

/** نقل البيانات بالفلاشة بين أجهزة الموظفين وجهاز الأدمن */
@Module({
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}
