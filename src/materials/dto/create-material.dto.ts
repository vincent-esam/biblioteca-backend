import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum CreateMaterialFormat {
  FISICO = 'FISICO',
  PDF = 'PDF',
  MIXTO = 'MIXTO',
}

export enum CreateMaterialStatus {
  DISPONIBLE = 'DISPONIBLE',
  PRESTADO = 'PRESTADO',
  DIGITAL = 'DIGITAL',
  RESERVADO = 'RESERVADO',
  ARCHIVADO = 'ARCHIVADO',
}

export class CreateMaterialDto {
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  isbn?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  year?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  pages?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  language?: string;

  @IsOptional()
  @IsEnum(CreateMaterialFormat)
  format?: CreateMaterialFormat;

  @IsOptional()
  @IsEnum(CreateMaterialStatus)
  status?: CreateMaterialStatus;

  @IsOptional()
  @IsUrl()
  coverUrl?: string;

  @IsOptional()
  @IsUrl()
  fileUrl?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  physicalCopies?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  digitalCopies?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  authorIds?: number[];
}
