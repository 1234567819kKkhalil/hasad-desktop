import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  pageSize?: number;

  @ApiPropertyOptional({ description: 'بحث بالاسم أو رقم الهوية' })
  @IsOptional() @IsString()
  q?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  from?: string;

  @ApiPropertyOptional() @IsOptional() @IsString()
  to?: string;

  @ApiPropertyOptional({ enum: ['xlsx', 'pdf', 'doc'] })
  @IsOptional() @IsIn(['xlsx', 'pdf', 'doc'])
  format?: 'xlsx' | 'pdf' | 'doc';
}
