import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';

export class SaveWidowDto {
  @ApiPropertyOptional({ description: 'UUID للأرملة الجديدة (يولده الجهاز)' }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() martyrId: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{9}$/, { message: 'nationalId must be 9 digits' }) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[0-9+\- ]{6,20}$/) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) walletNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRemarried?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsIn(['WIDOW', 'REMARRIED', 'DECEASED']) status?: 'WIDOW' | 'REMARRIED' | 'DECEASED';
  @ApiPropertyOptional() @IsOptional() @IsDateString() remarriedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deathDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() clientUpdatedAt?: string;
}

export class WidowListQuery extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) includeRemarried?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasWallet?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasChildren?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['WIDOW', 'REMARRIED', 'DECEASED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() martyrId?: string;
}
