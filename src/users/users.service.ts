import { Injectable, NotFoundException, NotImplementedException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersQueryDto } from './dto/users-query.dto';
import { LegacyLibraryService } from '../legacy/legacy-library.service';

@Injectable()
export class UsersService {
  constructor(private readonly legacyLibrary: LegacyLibraryService) {}

  async findAll(query: UsersQueryDto) {
    return this.legacyLibrary.findUsers(query);
  }

  async findOne(id: number) {
    const user = await this.legacyLibrary.findUserById(id);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado.');
    }

    return user;
  }

  async create(_dto: CreateUserDto) {
    throw new NotImplementedException(
      'La escritura de usuarios sobre la base antigua aun no esta migrada.',
    );
  }

  async update(_id: number, _dto: UpdateUserDto) {
    throw new NotImplementedException(
      'La edicion de usuarios sobre la base antigua aun no esta migrada.',
    );
  }
}
