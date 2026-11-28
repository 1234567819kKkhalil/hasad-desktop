import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { BenefitTypeDto, DonorDto, UpdateBenefitTypeDto, UpdateDonorDto } from './lookups.dto.js';
import { LookupsService } from './lookups.service.js';

@ApiTags('lookups')
@ApiBearerAuth()
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookups: LookupsService) {}

  // قوائم القراءة متاحة لأي مستخدم مسجّل لأنها لازمة في نماذج الإدخال
  @Get('benefit-types')
  types() {
    return this.lookups.listTypes();
  }

  @Post('benefit-types')
  @RequirePermission('lookups', 'create')
  createType(@Body() dto: BenefitTypeDto, @ReqMeta() meta: RequestMeta) {
    return this.lookups.createType(dto, meta);
  }

  @Patch('benefit-types/:id')
  @RequirePermission('lookups', 'update')
  updateType(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBenefitTypeDto, @ReqMeta() meta: RequestMeta) {
    return this.lookups.updateType(id, dto, meta);
  }

  @Delete('benefit-types/:id')
  @RequirePermission('lookups', 'delete')
  removeType(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.lookups.removeType(id, meta);
  }

  @Get('donors')
  donors() {
    return this.lookups.listDonors();
  }

  @Post('donors')
  @RequirePermission('lookups', 'create')
  createDonor(@Body() dto: DonorDto, @ReqMeta() meta: RequestMeta) {
    return this.lookups.createDonor(dto, meta);
  }

  @Patch('donors/:id')
  @RequirePermission('lookups', 'update')
  updateDonor(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDonorDto, @ReqMeta() meta: RequestMeta) {
    return this.lookups.updateDonor(id, dto, meta);
  }

  @Delete('donors/:id')
  @RequirePermission('lookups', 'delete')
  removeDonor(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.lookups.removeDonor(id, meta);
  }
}
