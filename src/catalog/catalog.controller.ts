import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { MaterialQueryDto } from './dto/material-query.dto';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('materials')
  findMaterials(@Query() query: MaterialQueryDto) {
    return this.catalogService.findMaterials(query);
  }

  @Get('materials/:idOrSlug')
  findMaterialById(@Param('idOrSlug') idOrSlug: string) {
    return this.catalogService.findMaterialById(idOrSlug);
  }
}
