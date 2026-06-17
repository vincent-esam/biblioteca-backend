import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { MaterialQueryDto } from '../catalog/dto/material-query.dto';
import { slugify } from '../common/utils/slugify';
import { MaterialFormat, MaterialStatus, Prisma } from '../generated/prisma/client';
import { LegacyLibraryService } from '../legacy/legacy-library.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLegacyMaterialDto } from './dto/create-legacy-material.dto';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly legacyLibrary: LegacyLibraryService,
  ) {}

  async findAll(query: MaterialQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.MaterialWhereInput = {
      deletedAt: null,
      ...(query.q ? { title: { contains: query.q } } : {}),
      ...(query.format ? { format: query.format as MaterialFormat } : {}),
      ...(query.status ? { status: query.status as MaterialStatus } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        skip,
        take: limit,
        include: {
          category: true,
          authors: {
            include: {
              author: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.material.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const material = await this.prisma.material.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        authors: {
          include: {
            author: true,
          },
        },
      },
    });

    if (!material) {
      throw new NotFoundException('Material no encontrado.');
    }

    return material;
  }

  async create(dto: CreateMaterialDto) {
    const slug = await this.buildUniqueSlug(dto.title);

    if (dto.isbn) {
      const materialWithSameIsbn = await this.prisma.material.findUnique({
        where: { isbn: dto.isbn.trim() },
      });
      if (materialWithSameIsbn && !materialWithSameIsbn.deletedAt) {
        throw new ConflictException('Ya existe un material con ese ISBN.');
      }
    }

    return this.prisma.material.create({
      data: {
        slug,
        title: dto.title.trim(),
        subtitle: dto.subtitle?.trim(),
        summary: dto.summary?.trim(),
        isbn: dto.isbn?.trim(),
        year: dto.year,
        pages: dto.pages,
        language: dto.language?.trim() ?? 'es',
        format: (dto.format as MaterialFormat | undefined) ?? MaterialFormat.FISICO,
        status: (dto.status as MaterialStatus | undefined) ?? MaterialStatus.DISPONIBLE,
        coverUrl: dto.coverUrl,
        fileUrl: dto.fileUrl,
        location: dto.location?.trim(),
        physicalCopies: dto.physicalCopies ?? 1,
        digitalCopies: dto.digitalCopies ?? 0,
        category: dto.categoryId ? { connect: { id: dto.categoryId } } : undefined,
        authors: dto.authorIds?.length
          ? {
              create: dto.authorIds.map((authorId) => ({
                author: {
                  connect: { id: authorId },
                },
              })),
            }
          : undefined,
      },
      include: {
        category: true,
        authors: {
          include: {
            author: true,
          },
        },
      },
    });
  }

  async createLegacy(dto: CreateLegacyMaterialDto) {
    return this.legacyLibrary.createMaterial(dto);
  }

  async getFormMeta() {
    return this.legacyLibrary.getMaterialFormMeta();
  }

  async uploadAsset(file: any, kind: 'pdf' | 'cover') {
    if (!file) {
      throw new BadRequestException('No se recibio ningun archivo.');
    }

    const originalName = String(file.originalname ?? 'archivo');
    const sanitizedName = slugify(originalName.replace(/\.[^.]+$/, '')) || 'material';
    const extension = this.resolveAssetExtension(file, kind);
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const folder = kind === 'pdf' ? 'pdfs' : 'covers';
    const relativeDirectory = ['storage', 'materials', folder, year, month];
    const fileName = `${sanitizedName}-${Date.now()}${extension}`;
    const absoluteDirectory = join(process.cwd(), ...relativeDirectory);
    const absolutePath = join(absoluteDirectory, fileName);
    const relativePath = [...relativeDirectory, fileName].join('/').replace(/\\/g, '/');

    await mkdir(absoluteDirectory, { recursive: true });
    await writeFile(absolutePath, file.buffer);

    return {
      kind,
      originalName,
      path: relativePath,
      url: `/${relativePath}`,
    };
  }

  async update(id: number, dto: UpdateMaterialDto) {
    const current = await this.ensureExists(id);

    if (dto.isbn && dto.isbn.trim() !== current.isbn) {
      const materialWithSameIsbn = await this.prisma.material.findUnique({
        where: { isbn: dto.isbn.trim() },
      });
      if (materialWithSameIsbn && materialWithSameIsbn.id !== id && !materialWithSameIsbn.deletedAt) {
        throw new ConflictException('Ya existe un material con ese ISBN.');
      }
    }

    const nextSlug =
      dto.title && dto.title.trim() !== current.title
        ? await this.buildUniqueSlug(dto.title, id)
        : current.slug;

    await this.prisma.material.update({
      where: { id },
      data: {
        slug: nextSlug,
        title: dto.title?.trim(),
        subtitle: dto.subtitle?.trim(),
        summary: dto.summary?.trim(),
        isbn: dto.isbn?.trim(),
        year: dto.year,
        pages: dto.pages,
        language: dto.language?.trim(),
        format: dto.format as MaterialFormat | undefined,
        status: dto.status as MaterialStatus | undefined,
        coverUrl: dto.coverUrl,
        fileUrl: dto.fileUrl,
        location: dto.location?.trim(),
        physicalCopies: dto.physicalCopies,
        digitalCopies: dto.digitalCopies,
        category: dto.categoryId !== undefined ? { connect: { id: dto.categoryId } } : undefined,
      },
    });

    if (dto.authorIds) {
      await this.prisma.materialAuthor.deleteMany({
        where: { materialId: id },
      });

      if (dto.authorIds.length) {
        await this.prisma.materialAuthor.createMany({
          data: dto.authorIds.map((authorId) => ({
            materialId: id,
            authorId,
          })),
          skipDuplicates: true,
        });
      }
    }

    return this.findOne(id);
  }

  async remove(id: number) {
    await this.ensureExists(id);

    return this.prisma.material.update({
      where: { id },
      data: {
        isActive: false,
        deletedAt: new Date(),
        status: MaterialStatus.ARCHIVADO,
      },
    });
  }

  async restore(id: number) {
    const material = await this.prisma.material.findUnique({
      where: { id },
    });

    if (!material) {
      throw new NotFoundException('Material no encontrado.');
    }

    return this.prisma.material.update({
      where: { id },
      data: {
        isActive: true,
        deletedAt: null,
        status:
          material.status === MaterialStatus.ARCHIVADO ? MaterialStatus.DISPONIBLE : material.status,
      },
    });
  }

  private async ensureExists(id: number) {
    const material = await this.prisma.material.findFirst({
      where: { id, deletedAt: null },
    });

    if (!material) {
      throw new NotFoundException('Material no encontrado.');
    }

    return material;
  }

  private async buildUniqueSlug(title: string, currentId?: number) {
    const baseSlug = slugify(title);
    let candidate = baseSlug;
    let suffix = 1;

    while (true) {
      const existing = await this.prisma.material.findFirst({
        where: {
          slug: candidate,
          ...(currentId ? { NOT: { id: currentId } } : {}),
        },
      });

      if (!existing) {
        return candidate;
      }

      suffix += 1;
      candidate = `${baseSlug}-${suffix}`;
    }
  }

  private resolveAssetExtension(file: any, kind: 'pdf' | 'cover') {
    const mimeType = String(file.mimetype ?? '').toLowerCase();
    const originalExtension = extname(String(file.originalname ?? '')).toLowerCase();

    if (kind === 'pdf') {
      if (mimeType !== 'application/pdf' && originalExtension !== '.pdf') {
        throw new BadRequestException('El archivo debe ser un PDF.');
      }

      return '.pdf';
    }

    const allowedImageTypes = new Map<string, string>([
      ['image/jpeg', '.jpg'],
      ['image/png', '.png'],
      ['image/webp', '.webp'],
      ['image/jpg', '.jpg'],
    ]);

    const extension = allowedImageTypes.get(mimeType) ?? originalExtension;

    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(extension)) {
      throw new BadRequestException('La portada debe ser JPG, PNG o WEBP.');
    }

    return extension === '.jpeg' ? '.jpg' : extension;
  }
}
