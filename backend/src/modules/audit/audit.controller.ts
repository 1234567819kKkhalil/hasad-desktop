import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/auth/decorators.js';
import { AuditService, type AuditQuery } from './audit.service.js';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermission('audit', 'view')
  list(@Query() q: AuditQuery) {
    return this.audit.list(q);
  }

  @Get('entities')
  @RequirePermission('audit', 'view')
  entities() {
    return this.audit.entities();
  }
}
