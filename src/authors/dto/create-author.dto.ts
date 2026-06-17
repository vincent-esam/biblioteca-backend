import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAuthorDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  paternalLastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  maternalLastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  pseudonym?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  specialty?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  biography?: string;
}
