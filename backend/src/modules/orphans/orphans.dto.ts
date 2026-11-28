import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class SaveOrphanDto {
  @ApiPropertyOptional({ description: 'UUID لليتيم الجديد (يولده الجهاز)' }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() martyrId: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{9}$/, { message: 'nationalId must be 9 digits' }) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() birthDate?: string;
  @ApiProperty() @IsIn(['MALE', 'FEMALE']) gender: 'MALE' | 'FEMALE';
  @ApiPropertyOptional() @IsOptional() @IsUUID() motherId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() clientUpdatedAt?: string;
}
