import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { CreateUserRole, CreateUserStatus } from './create-user.dto';

export class UsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(CreateUserRole)
  role?: CreateUserRole;

  @IsOptional()
  @IsEnum(CreateUserStatus)
  status?: CreateUserStatus;
}
