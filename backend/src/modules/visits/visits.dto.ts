import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';

export const VISIT_STATUS = ['PLANNED', 'DONE', 'CANCELLED'] as const;

export class SaveVisitDto {
  @ApiPropertyOptional({ description: 'UUID يولّده الجهاز' }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() martyrId: string;
  @ApiProperty() @IsDateString() visitDate: string;
  @ApiPropertyOptional({ example: '10:30' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) visitTime?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) purpose?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) visitors?: string | null;
  @ApiPropertyOptional({ enum: VISIT_STATUS }) @IsOptional() @IsIn(VISIT_STATUS) status?: (typeof VISIT_STATUS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) outcome?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() clientUpdatedAt?: string;
}

export class VisitListQuery extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() martyrId?: string;
  @ApiPropertyOptional({ enum: VISIT_STATUS }) @IsOptional() @IsIn(VISIT_STATUS) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) purpose?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) visitors?: string;
  @ApiPropertyOptional({ enum: ['upcoming', 'today', 'past', 'overdue'] })
  @IsOptional() @IsIn(['upcoming', 'today', 'past', 'overdue']) when?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT']) classification?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) deleted?: string;
}
