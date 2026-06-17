import { Injectable } from '@nestjs/common';
import { CreateCategoryDto } from './dto/create-category.dto';
import { LegacyLibraryService } from '../legacy/legacy-library.service';

@Injectable()
export class CategoriesService {
  constructor(private readonly legacyLibrary: LegacyLibraryService) {}

  async findAll() {
    return this.legacyLibrary.findCategories();
  }

  async create(dto: CreateCategoryDto) {
    return this.legacyLibrary.createCategory(dto);
  }
}
