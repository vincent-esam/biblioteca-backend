import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export enum CatalogFormat {
  FISICO = 'FISICO',
  PDF = 'PDF',
  MIXTO = 'MIXTO',
}

export enum CatalogStatus {
  DISPONIBLE = 'DISPONIBLE',
  PRESTADO = 'PRESTADO',
  DIGITAL = 'DIGITAL',
  RESERVADO = 'RESERVADO',
  ARCHIVADO = 'ARCHIVADO',
}

export class MaterialQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsEnum(CatalogFormat)
  format?: CatalogFormat;

  @IsOptional()
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;
}
