import { ArrayUnique, IsArray, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateLegacyMaterialDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subtitle?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  isbn?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  primaryAuthorId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  editorialId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  languageId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  formatId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  edition?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pages?: number;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  coverPath?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  filePath?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  additionalAuthorIds?: number[];
}
