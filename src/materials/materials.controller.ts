import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MaterialQueryDto } from '../catalog/dto/material-query.dto';
import { CreateLegacyMaterialDto } from './dto/create-legacy-material.dto';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { MaterialsService } from './materials.service';

@Controller('materials')
export class MaterialsController {
  constructor(private readonly materialsService: MaterialsService) {}

  @Get()
  findAll(@Query() query: MaterialQueryDto) {
    return this.materialsService.findAll(query);
  }

  @Get('meta/form')
  getFormMeta() {
    return this.materialsService.getFormMeta();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.materialsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateMaterialDto) {
    return this.materialsService.create(dto);
  }

  @Post('legacy')
  createLegacy(@Body() dto: CreateLegacyMaterialDto) {
    return this.materialsService.createLegacy(dto);
  }

  @Post('upload/:kind')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 25 * 1024 * 1024,
      },
    }),
  )
  uploadAsset(@Param('kind') kind: string, @UploadedFile() file: any) {
    if (kind !== 'pdf' && kind !== 'cover') {
      throw new BadRequestException('Tipo de archivo no soportado.');
    }

    return this.materialsService.uploadAsset(file, kind);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMaterialDto) {
    return this.materialsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.materialsService.remove(id);
  }

  @Patch(':id/restore')
  restore(@Param('id', ParseIntPipe) id: number) {
    return this.materialsService.restore(id);
  }
}
