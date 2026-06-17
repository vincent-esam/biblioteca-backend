import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export enum CreateUserRole {
  ADMINISTRADOR = 'ADMINISTRADOR',
  BIBLIOTECARIO = 'BIBLIOTECARIO',
  ESTUDIANTE = 'ESTUDIANTE',
  DOCENTE = 'DOCENTE',
}

export enum CreateUserStatus {
  ACTIVO = 'ACTIVO',
  PENDIENTE = 'PENDIENTE',
  SUSPENDIDO = 'SUSPENDIDO',
}

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  firstName: string;

  @IsString()
  @MinLength(2)
  lastName: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsEnum(CreateUserRole)
  role?: CreateUserRole;

  @IsOptional()
  @IsEnum(CreateUserStatus)
  status?: CreateUserStatus;
}
