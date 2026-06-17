import { Injectable } from '@nestjs/common';
import { CreateAuthorDto } from './dto/create-author.dto';
import { LegacyLibraryService } from '../legacy/legacy-library.service';

@Injectable()
export class AuthorsService {
  constructor(private readonly legacyLibrary: LegacyLibraryService) {}

  async findAll() {
    return this.legacyLibrary.findAuthors();
  }

  async create(dto: CreateAuthorDto) {
    return this.legacyLibrary.createAuthor(dto);
  }
}
