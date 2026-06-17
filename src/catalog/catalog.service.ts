import { Injectable, NotFoundException } from '@nestjs/common';
import { MaterialQueryDto } from './dto/material-query.dto';
import { LegacyLibraryService } from '../legacy/legacy-library.service';

@Injectable()
export class CatalogService {
  constructor(private readonly legacyLibrary: LegacyLibraryService) {}

  async findMaterials(query: MaterialQueryDto) {
    return this.legacyLibrary.findCatalogMaterials(query);
  }

  async findMaterialById(idOrSlug: string) {
    const material = await this.legacyLibrary.findCatalogMaterialByIdOrSlug(idOrSlug);

    if (!material) {
      throw new NotFoundException('Material no encontrado.');
    }

    return material;
  }
}
