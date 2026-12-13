import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';

export const MARITAL = ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWER'] as const;
export const CLASSIFICATION = ['NEEDY', 'MEDIUM', 'GOOD', 'EXCELLENT'] as const;
export const PERSON_STATUS = ['MARTYR', 'PRISONER', 'MISSING'] as const;
export const WIFE_STATUS = ['WIDOW', 'REMARRIED', 'DECEASED'] as const;
export const INCOME_SOURCE = ['UNEMPLOYED', 'FULL_TIME', 'GOVERNMENT', 'PRIVATE', 'OTHER'] as const;
export const HOUSING_TYPE = ['CONCRETE', 'ZINC', 'TENT'] as const;
export const HOUSING_OWNERSHIP = ['OWNED', 'RENTED', 'CAMP'] as const;
const ID9 = /^\d{9}$/;
const PHONE = /^[0-9+\- ]{6,20}$/;

export class WifeDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(ID9, { message: 'nationalId must be 9 digits' }) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) walletNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRemarried?: boolean;
  @ApiPropertyOptional({ enum: WIFE_STATUS }) @IsOptional() @IsEnum(WIFE_STATUS) status?: (typeof WIFE_STATUS)[number];
  @ApiPropertyOptional() @IsOptional() @IsDateString() remarriedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deathDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

/** حالة الزوجة: أرملة / تزوجت (مع تاريخ الزواج) / متوفاة (مع تاريخ الوفاة) */
export function wifeStatusData(w: { status?: string; isRemarried?: boolean; remarriedAt?: string; deathDate?: string }) {
  const status = (w.status ?? (w.isRemarried ? 'REMARRIED' : 'WIDOW')) as (typeof WIFE_STATUS)[number];
  return {
    status,
    isRemarried: status === 'REMARRIED',
    remarriedAt: status === 'REMARRIED' && w.remarriedAt ? new Date(w.remarriedAt) : null,
    deathDate: status === 'DECEASED' && w.deathDate ? new Date(w.deathDate) : null,
  };
}

export class ChildDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) fullName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(ID9, { message: 'nationalId must be 9 digits' }) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() birthDate?: string;
  @ApiProperty({ enum: ['MALE', 'FEMALE'] }) @IsIn(['MALE', 'FEMALE']) gender: 'MALE' | 'FEMALE';
  @ApiPropertyOptional() @IsOptional() @IsUUID() motherId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class SaveMartyrDto {
  @ApiPropertyOptional({ description: 'UUID يولّده الجهاز (للعمل بدون نت)' })
  @IsOptional() @IsUUID() id?: string;

  @ApiProperty() @IsString() @MinLength(3) @MaxLength(150) fullName: string;
  @ApiProperty() @Matches(ID9, { message: 'nationalId must be 9 digits' }) nationalId: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() martyrdomDate?: string;
  @ApiProperty({ enum: MARITAL }) @IsEnum(MARITAL) maritalStatus: (typeof MARITAL)[number];
  @ApiProperty({ enum: CLASSIFICATION }) @IsEnum(CLASSIFICATION) classification: (typeof CLASSIFICATION)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;

  // الحالة والعمل والسكن
  @ApiPropertyOptional({ enum: PERSON_STATUS }) @IsOptional() @IsEnum(PERSON_STATUS) personStatus?: (typeof PERSON_STATUS)[number];
  @ApiPropertyOptional({ enum: INCOME_SOURCE }) @IsOptional() @IsEnum(INCOME_SOURCE) incomeSource?: (typeof INCOME_SOURCE)[number] | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) employer?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) rank?: string | null;
  @ApiPropertyOptional({ enum: HOUSING_TYPE }) @IsOptional() @IsEnum(HOUSING_TYPE) housingType?: (typeof HOUSING_TYPE)[number] | null;
  @ApiPropertyOptional({ enum: HOUSING_OWNERSHIP }) @IsOptional() @IsEnum(HOUSING_OWNERSHIP) housingOwnership?: (typeof HOUSING_OWNERSHIP)[number] | null;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) guardianName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) guardianRelation?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(ID9, { message: 'guardianNationalId must be 9 digits' }) guardianNationalId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) guardianPhone?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) guardianAltPhone?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) palpayWallet?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) bankName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) bankAccount?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) jawwalPay?: string;

  @ApiPropertyOptional({ type: [WifeDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => WifeDto)
  wives?: WifeDto[];

  @ApiPropertyOptional({ type: [ChildDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => ChildDto)
  children?: ChildDto[];

  @ApiPropertyOptional({ description: 'وقت التعديل على الجهاز، لحل التعارض عند المزامنة' })
  @IsOptional() @IsDateString() clientUpdatedAt?: string;
}

export class MartyrListQuery extends ListQueryDto {
  @ApiPropertyOptional({ enum: CLASSIFICATION }) @IsOptional() @IsEnum(CLASSIFICATION) classification?: string;
  @ApiPropertyOptional({ enum: MARITAL }) @IsOptional() @IsEnum(MARITAL) maritalStatus?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() martyrdomFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() martyrdomTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasChildren?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) deleted?: string;
  // فلترة مفصّلة
  @ApiPropertyOptional({ enum: PERSON_STATUS }) @IsOptional() @IsEnum(PERSON_STATUS) personStatus?: string;
  @ApiPropertyOptional({ enum: INCOME_SOURCE }) @IsOptional() @IsEnum(INCOME_SOURCE) incomeSource?: string;
  @ApiPropertyOptional({ enum: HOUSING_TYPE }) @IsOptional() @IsEnum(HOUSING_TYPE) housingType?: string;
  @ApiPropertyOptional({ enum: HOUSING_OWNERSHIP }) @IsOptional() @IsEnum(HOUSING_OWNERSHIP) housingOwnership?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) employer?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasGuardian?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasWallet?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasPhoto?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hasWives?: string;
  @ApiPropertyOptional({ enum: ['createdAt', 'fullName', 'martyrdomDate', 'fileNumber'] })
  @IsOptional() @IsIn(['createdAt', 'fullName', 'martyrdomDate', 'fileNumber']) sort?: string;
  @ApiPropertyOptional({ enum: ['asc', 'desc'] }) @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}

export const DOC_KINDS = ['DEATH_CERT', 'MARTYR_ID', 'GUARDIAN_ID', 'BIRTH_CERT', 'WIFE_ID', 'PHOTO', 'CHILD_PHOTO', 'BIOGRAPHY', 'OTHER'] as const;

export class UploadDocumentDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ enum: DOC_KINDS }) @IsEnum(DOC_KINDS) kind: (typeof DOC_KINDS)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerId?: string;
  @ApiPropertyOptional({ description: 'عنوان الورقة (للأوراق الأخرى)' }) @IsOptional() @IsString() @MaxLength(150) title?: string;
}
