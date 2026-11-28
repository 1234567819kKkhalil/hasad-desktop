import { Module } from '@nestjs/common';
import { DocumentsController, MartyrsController } from './martyrs.controller.js';
import { MartyrsRepository } from './martyrs.repository.js';
import { DocumentsRepository } from './documents.repository.js';
import { MartyrsService } from './martyrs.service.js';
import { DocumentsService } from './documents.service.js';

@Module({
  controllers: [MartyrsController, DocumentsController],
  providers: [MartyrsRepository, DocumentsRepository, MartyrsService, DocumentsService],
  exports: [MartyrsService],
})
export class MartyrsModule {}
