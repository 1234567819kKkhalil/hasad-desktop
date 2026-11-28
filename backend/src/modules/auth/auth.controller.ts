import { Body, Controller, Get, Ip, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength } from 'class-validator';
import { CurrentUser, Public, ReqMeta, type RequestMeta } from '../../common/auth/decorators.js';
import type { AuthUser } from '../../common/auth/permissions.js';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { ChangePasswordDto } from '../users/users.dto.js';

class LoginDto {
  @ApiProperty() @IsString() @MaxLength(60) username: string;
  @ApiProperty() @IsString() @MaxLength(100) password: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto.username, dto.password, ip);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @ApiBearerAuth()
  @Post('refresh')
  refresh(@CurrentUser() user: AuthUser) {
    return this.auth.refresh(user);
  }

  @ApiBearerAuth()
  @Post('change-password')
  changePassword(@Body() dto: ChangePasswordDto, @ReqMeta() meta: RequestMeta) {
    return this.users.changeOwnPassword(meta.user.id, dto.currentPassword, dto.newPassword, meta);
  }
}
