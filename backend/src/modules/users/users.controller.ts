import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReqMeta, RequirePermission, type RequestMeta } from '../../common/auth/decorators.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { CreateUserDto, UpdateUserDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('users', 'view')
  list(@Query() q: ListQueryDto, @Query('deleted') deleted?: string) {
    return this.users.list({ ...q, deleted: deleted === 'true' });
  }

  @Get('templates')
  @RequirePermission('users', 'view')
  templates() {
    return this.users.templates();
  }

  /** هل الرمز مستخدم لموظف ثاني؟ (للتنبيه وانت بتكتب) */
  @Get('check-code/:code')
  @RequirePermission('users', 'view')
  checkCode(@Param('code') code: string, @Query('except') except?: string) {
    return this.users.isCodeTaken(code, except || undefined);
  }

  @Get(':id')
  @RequirePermission('users', 'view')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Post()
  @RequirePermission('users', 'create')
  create(@Body() dto: CreateUserDto, @ReqMeta() meta: RequestMeta) {
    return this.users.create(dto, meta);
  }

  @Patch(':id')
  @RequirePermission('users', 'update')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @ReqMeta() meta: RequestMeta) {
    return this.users.update(id, dto, meta);
  }

  @Delete(':id')
  @RequirePermission('users', 'delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.users.remove(id, meta);
  }

  @Post(':id/restore')
  @RequirePermission('users', 'update')
  restore(@Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.users.restore(id, meta);
  }
}
