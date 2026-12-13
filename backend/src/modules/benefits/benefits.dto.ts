import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min,
} from 'class-validator';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';

const RECIPIENT = ['WIFE', 'CHILD', 'GUARDIAN', 'FAMILY'] as const;
const CURRENCIES = ['ILS', 'USD', 'JOD', 'EUR'] as const;

class BenefitCommon {
  @ApiProperty() @IsUUID() benefitTypeId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) otherTypeText?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) amount?: number;
  @ApiPropertyOptional({ enum: CURRENCIES }) @IsOptional() @IsIn(CURRENCIES) currency?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() donorId?: string;
  @ApiProperty() @IsDateString() date: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class SaveBenefitDto extends BenefitCommon {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() martyrId: string;
  @ApiProperty({ enum: RECIPIENT }) @IsIn(RECIPIENT) recipientType: (typeof RECIPIENT)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() recipientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() clientUpdatedAt?: string;
}

export class BulkBenefitDto extends BenefitCommon {
  @ApiPropertyOptional({ description: 'UUID للدفعة (يولده الجهاز)' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2000) @IsUUID('all', { each: true })
  martyrIds: string[];
  @ApiProperty({ enum: ['GUARDIAN', 'WIFE', 'FAMILY'] }) @IsIn(['GUARDIAN', 'WIFE', 'FAMILY'])
  recipientMode: 'GUARDIAN' | 'WIFE' | 'FAMILY';
}

export class BenefitListQuery extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() martyrId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() benefitTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() donorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ enum: RECIPIENT }) @IsOptional() @IsIn(RECIPIENT) recipientType?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) deleted?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) signature?: string;
  // فلترة مفصّلة
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5) currency?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() minAmount?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() maxAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(['cash', 'inkind']) kind?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT']) classification?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['MARTYR', 'PRISONER', 'MISSING']) personStatus?: string;
}
