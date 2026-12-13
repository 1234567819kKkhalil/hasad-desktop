import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(40)
  @Matches(/^[a-zA-Z0-9._-]+$/, { message: 'username: letters, digits . _ - only' })
  username: string;

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120)
  fullName: string;

  /** رمز الموظف (مثلاً R100): حروف إنجليزية وأرقام وشرطة، بدون تكرار */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20)
  @Matches(/^[A-Za-z0-9-]{1,20}$/, { message: 'code: letters, digits and - only' })
  code?: string;

  @ApiProperty() @IsString() @MinLength(8) @MaxLength(100)
  password: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  isAdmin?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsObject()
  permissions?: Record<string, string[]>;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateUserDto extends PartialType(CreateUserDto) {}

export class ChangePasswordDto {
  @ApiProperty() @IsString()
  currentPassword: string;

  @ApiProperty() @IsString() @MinLength(8) @MaxLength(100)
  newPassword: string;
}
