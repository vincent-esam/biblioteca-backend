import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateAuthorDto } from '../authors/dto/create-author.dto';
import { CatalogFormat, CatalogStatus, MaterialQueryDto } from '../catalog/dto/material-query.dto';
import { CreateCategoryDto } from '../categories/dto/create-category.dto';
import { slugify } from '../common/utils/slugify';
import { Prisma } from '../generated/prisma/client';
import { CreateLegacyMaterialDto } from '../materials/dto/create-legacy-material.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserRole, CreateUserStatus } from '../users/dto/create-user.dto';
import { UsersQueryDto } from '../users/dto/users-query.dto';

type LegacyMaterialRow = {
  id: number | bigint;
  titulo: string;
  subtitulo: string | null;
  descripcion: string | null;
  isbn: string | null;
  fecha_registro: Date | string | null;
  numero_paginas: number | null;
  ruta_portada: string | null;
  ruta_archivo: string | null;
  estado: string;
  categoria: string | null;
  idioma: string | null;
  formato: string | null;
  editorial: string | null;
  autor: string | null;
};

type LegacyAuthorRow = {
  id: number | bigint;
  nombre: string;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  seudonimo: string | null;
  especialidad: string | null;
  estado: string;
  materiales: number | bigint | null;
};

type LegacyCategoryRow = {
  id: number | bigint;
  categoria: string;
  materiales: number | bigint | null;
};

type LegacyUserRow = {
  id: number | bigint;
  nombres: string;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  usuario: string;
  correo: string;
  estado: string;
  verificado: string;
  rol: string | null;
  creado_el: Date | string;
  actualizado_el: Date | string;
};

type LegacyAuthUserRow = LegacyUserRow & {
  contrasena: string;
};

export type LegacyCatalogMaterial = {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  year: number | null;
  format: 'FISICO' | 'PDF' | 'MIXTO';
  status: 'DISPONIBLE' | 'PRESTADO' | 'DIGITAL' | 'RESERVADO' | 'ARCHIVADO';
  cover: string;
  fileUrl: string;
  location: string;
  isbn: string;
  pages: number;
  language: string;
  summary: string;
  tags: string[];
};

export type LegacyAuthorSummary = {
  id: string;
  name: string;
  specialty: string;
  materials: number;
  status: 'activo' | 'revision';
};

export type LegacyCategorySummary = {
  id: string;
  name: string;
  description: string;
  materials: number;
  color: string;
};

export type LegacyUserSummary = {
  id: number;
  fullName: string;
  role: 'ADMINISTRADOR' | 'BIBLIOTECARIO' | 'DOCENTE' | 'ESTUDIANTE' | 'LECTOR';
  email: string;
  status: 'ACTIVO' | 'PENDIENTE' | 'SUSPENDIDO';
  username: string;
  createdAt: Date;
  updatedAt: Date;
};

export type LegacyMaterialFormMeta = {
  authors: Array<{ id: number; label: string }>;
  categories: Array<{ id: number; label: string }>;
  editorials: Array<{ id: number; label: string }>;
  languages: Array<{ id: number; label: string }>;
  formats: Array<{ id: number; label: string }>;
};

export type LegacyAuthUser = LegacyUserSummary & {
  passwordHash: string;
};

const IDENTIFIER_PATTERN = /^[A-Za-z0-9_]+$/;
const CATEGORY_COLORS = ['Jade', 'Azul', 'Vino', 'Dorado', 'Oliva', 'Coral'];

@Injectable()
export class LegacyLibraryService {
  private readonly legacyDatabaseName =
    process.env.LEGACY_DATABASE_NAME?.trim() || 'sistema_cocha';

  constructor(private readonly prisma: PrismaService) {
    if (!IDENTIFIER_PATTERN.test(this.legacyDatabaseName)) {
      throw new Error('LEGACY_DATABASE_NAME contiene un valor invalido.');
    }
  }

  async findCatalogMaterials(query: MaterialQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 12, 100);
    const skip = (page - 1) * limit;
    const materialQuery = this.buildMaterialQuery(query);

    const items = await this.prisma.$queryRaw<LegacyMaterialRow[]>(Prisma.sql`
      ${materialQuery.baseSelect}
      ${materialQuery.whereClause}
      ORDER BY l.creado_el DESC, l.id DESC
      LIMIT ${limit} OFFSET ${skip}
    `);
    const totalRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(DISTINCT l.id) AS total
      ${materialQuery.baseFrom}
      ${materialQuery.whereClause}
    `);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      items: items.map((row) => this.toCatalogMaterial(row)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findCatalogMaterialByIdOrSlug(idOrSlug: string) {
    const materialId = this.resolveMaterialId(idOrSlug);

    if (!materialId) {
      return null;
    }

    const items = await this.prisma.$queryRaw<LegacyMaterialRow[]>(Prisma.sql`
      ${this.buildMaterialBaseSelect()}
      WHERE l.id = ${materialId}
      LIMIT 1
    `);

    const material = items[0];

    if (!material) {
      return null;
    }

    return this.toCatalogMaterial(material);
  }

  async findAuthors() {
    const rows = await this.prisma.$queryRaw<LegacyAuthorRow[]>(Prisma.sql`
      SELECT
        a.id,
        a.nombre,
        a.apellido_paterno,
        a.apellido_materno,
        a.seudonimo,
        a.especialidad,
        a.estado,
        COALESCE(material_counts.materiales, 0) AS materiales
      FROM ${this.table('autores')} a
      LEFT JOIN (
        SELECT
          source.id_autor,
          COUNT(DISTINCT source.id_libro) AS materiales
        FROM (
          SELECT l.id_autor, l.id AS id_libro
          FROM ${this.table('libros')} l
          WHERE l.estado = 'activo'
          UNION ALL
          SELECT la.id_autor, la.id_libro
          FROM ${this.table('libros_autores')} la
          INNER JOIN ${this.table('libros')} l2 ON l2.id = la.id_libro
          WHERE l2.estado = 'activo'
        ) source
        GROUP BY source.id_autor
      ) material_counts ON material_counts.id_autor = a.id
      ORDER BY a.nombre ASC, a.apellido_paterno ASC, a.id ASC
    `);

    return rows.map((row) => ({
      id: String(row.id),
      name: this.buildAuthorName(row),
      specialty: row.especialidad?.trim() || 'Sin especialidad registrada',
      materials: Number(row.materiales ?? 0),
      status: row.estado === 'activo' ? 'activo' : 'revision',
    }));
  }

  async findCategories() {
    const rows = await this.prisma.$queryRaw<LegacyCategoryRow[]>(Prisma.sql`
      SELECT
        c.id,
        c.categoria,
        COUNT(DISTINCT l.id) AS materiales
      FROM ${this.table('categorias')} c
      LEFT JOIN ${this.table('libros')} l ON l.id_categoria = c.id AND l.estado = 'activo'
      WHERE c.estado = 'activo'
      GROUP BY c.id, c.categoria
      ORDER BY c.categoria ASC
    `);

    return rows.map((row, index) => ({
      id: String(row.id),
      name: row.categoria,
      description: `Materiales clasificados en ${row.categoria}.`,
      materials: Number(row.materiales ?? 0),
      color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    }));
  }

  async findUsers(query: UsersQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 10, 100);
    const skip = (page - 1) * limit;
    const whereClause = this.buildUsersWhere(query);

    const items = await this.prisma.$queryRaw<LegacyUserRow[]>(Prisma.sql`
      SELECT
        u.id,
        u.nombres,
        u.apellido_paterno,
        u.apellido_materno,
        u.usuario,
        u.correo,
        u.estado,
        u.verificado,
        r.rol,
        u.creado_el,
        u.actualizado_el
      FROM ${this.table('usuarios')} u
      LEFT JOIN ${this.table('roles')} r ON r.id = u.id_rol
      ${whereClause}
      ORDER BY u.creado_el DESC, u.id DESC
      LIMIT ${limit} OFFSET ${skip}
    `);
    const totalRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table('usuarios')} u
      LEFT JOIN ${this.table('roles')} r ON r.id = u.id_rol
      ${whereClause}
    `);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      items: items.map((row) => this.toUserSummary(row)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findUserById(id: number) {
    const items = await this.prisma.$queryRaw<LegacyUserRow[]>(Prisma.sql`
      SELECT
        u.id,
        u.nombres,
        u.apellido_paterno,
        u.apellido_materno,
        u.usuario,
        u.correo,
        u.estado,
        u.verificado,
        r.rol,
        u.creado_el,
        u.actualizado_el
      FROM ${this.table('usuarios')} u
      LEFT JOIN ${this.table('roles')} r ON r.id = u.id_rol
      WHERE u.id = ${id}
      LIMIT 1
    `);

    return items[0] ? this.toUserSummary(items[0]) : null;
  }

  async createAuthor(dto: CreateAuthorDto) {
    const name = dto.name.trim();
    const paternalLastName = dto.paternalLastName?.trim() || null;
    const maternalLastName = dto.maternalLastName?.trim() || null;
    const pseudonym = dto.pseudonym?.trim() || null;
    const email = dto.email?.toLowerCase().trim() || null;

    const duplicateRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table('autores')}
      WHERE nombre = ${name}
        AND COALESCE(apellido_paterno, '') = ${paternalLastName ?? ''}
        AND COALESCE(apellido_materno, '') = ${maternalLastName ?? ''}
    `);

    if (Number(duplicateRows[0]?.total ?? 0) > 0) {
      throw new ConflictException('Ya existe un autor con esos datos.');
    }

    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO ${this.table('autores')} (
        nombre,
        apellido_paterno,
        apellido_materno,
        seudonimo,
        correo,
        especialidad,
        biografia,
        estado
      )
      VALUES (
        ${name},
        ${paternalLastName},
        ${maternalLastName},
        ${pseudonym},
        ${email},
        ${dto.specialty?.trim() || null},
        ${dto.biography?.trim() || null},
        'activo'
      )
    `);

    return this.findAuthors();
  }

  async createCategory(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const duplicateRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table('categorias')}
      WHERE LOWER(categoria) = ${name.toLowerCase()}
    `);

    if (Number(duplicateRows[0]?.total ?? 0) > 0) {
      throw new ConflictException('Ya existe una categoria con ese nombre.');
    }

    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO ${this.table('categorias')} (categoria, estado)
      VALUES (${name}, 'activo')
    `);

    return this.findCategories();
  }

  async getMaterialFormMeta(): Promise<LegacyMaterialFormMeta> {
    const [authors, categories, editorials, languages, formats] = await Promise.all([
      this.prisma.$queryRaw<Array<{ id: number | bigint; label: string }>>(Prisma.sql`
        SELECT
          id,
          TRIM(CONCAT_WS(' ', nombre, apellido_paterno, apellido_materno, NULLIF(seudonimo, ''))) AS label
        FROM ${this.table('autores')}
        WHERE estado = 'activo'
        ORDER BY nombre ASC, apellido_paterno ASC
      `),
      this.prisma.$queryRaw<Array<{ id: number | bigint; label: string }>>(Prisma.sql`
        SELECT id, categoria AS label
        FROM ${this.table('categorias')}
        WHERE estado = 'activo'
        ORDER BY categoria ASC
      `),
      this.prisma.$queryRaw<Array<{ id: number | bigint; label: string }>>(Prisma.sql`
        SELECT id, nombre AS label
        FROM ${this.table('editoriales')}
        WHERE estado = 'activo'
        ORDER BY nombre ASC
      `),
      this.prisma.$queryRaw<Array<{ id: number | bigint; label: string }>>(Prisma.sql`
        SELECT id, nombre AS label
        FROM ${this.table('idiomas')}
        WHERE estado = 'activo'
        ORDER BY nombre ASC
      `),
      this.prisma.$queryRaw<Array<{ id: number | bigint; label: string }>>(Prisma.sql`
        SELECT id, formato AS label
        FROM ${this.table('formatos')}
        WHERE estado = 'activo'
        ORDER BY formato ASC
      `),
    ]);

    return {
      authors: authors.map((item) => ({ id: Number(item.id), label: item.label })),
      categories: categories.map((item) => ({ id: Number(item.id), label: item.label })),
      editorials: editorials.map((item) => ({ id: Number(item.id), label: item.label })),
      languages: languages.map((item) => ({ id: Number(item.id), label: item.label })),
      formats: formats.map((item) => ({ id: Number(item.id), label: item.label })),
    };
  }

  async createMaterial(dto: CreateLegacyMaterialDto) {
    const duplicateRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table('libros')}
      WHERE isbn IS NOT NULL
        AND isbn <> ''
        AND isbn = ${dto.isbn?.trim() || ''}
    `);

    if (dto.isbn?.trim() && Number(duplicateRows[0]?.total ?? 0) > 0) {
      throw new ConflictException('Ya existe un material con ese ISBN.');
    }

    const year = new Date().getFullYear();
    const dateString = `${year}-01-01`;

    await this.ensureLegacyReferenceExists('autores', dto.primaryAuthorId, 'Autor principal no encontrado.');
    await this.ensureLegacyReferenceExists('categorias', dto.categoryId, 'Categoria no encontrada.');
    await this.ensureLegacyReferenceExists('editoriales', dto.editorialId, 'Editorial no encontrada.');
    await this.ensureLegacyReferenceExists('idiomas', dto.languageId, 'Idioma no encontrado.');
    await this.ensureLegacyReferenceExists('formatos', dto.formatId, 'Formato no encontrado.');

    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO ${this.table('libros')} (
        titulo,
        estado,
        id_categoria,
        id_autor,
        ruta_portada,
        ruta_archivo,
        descripcion,
        isbn,
        fecha_registro,
        subtitulo,
        id_editorial,
        edicion,
        numero_paginas,
        id_idioma,
        id_formato
      )
      VALUES (
        ${dto.title.trim()},
        'activo',
        ${dto.categoryId},
        ${dto.primaryAuthorId},
        ${dto.coverPath?.trim() || null},
        ${dto.filePath?.trim() || null},
        ${dto.description?.trim() || null},
        ${dto.isbn?.trim() || null},
        ${dateString},
        ${dto.subtitle?.trim() || null},
        ${dto.editorialId},
        ${dto.edition ?? null},
        ${dto.pages ?? null},
        ${dto.languageId},
        ${dto.formatId}
      )
    `);

    const createdRows = await this.prisma.$queryRaw<Array<{ id: number | bigint }>>(Prisma.sql`
      SELECT id
      FROM ${this.table('libros')}
      ORDER BY id DESC
      LIMIT 1
    `);

    const materialId = Number(createdRows[0]?.id ?? 0);

    if (!materialId) {
      throw new Error('No se pudo recuperar el material creado.');
    }

    const additionalAuthorIds = (dto.additionalAuthorIds ?? []).filter(
      (authorId) => authorId !== dto.primaryAuthorId,
    );

    for (const authorId of additionalAuthorIds) {
      await this.ensureLegacyReferenceExists('autores', authorId, 'Autor adicional no encontrado.');
      await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO ${this.table('libros_autores')} (id_libro, id_autor)
        VALUES (${materialId}, ${authorId})
      `);
    }

    return this.findCatalogMaterialByIdOrSlug(String(materialId));
  }

  async findAuthUserByEmail(email: string) {
    const items = await this.prisma.$queryRaw<LegacyAuthUserRow[]>(Prisma.sql`
      SELECT
        u.id,
        u.nombres,
        u.apellido_paterno,
        u.apellido_materno,
        u.usuario,
        u.correo,
        u.contrasena,
        u.estado,
        u.verificado,
        r.rol,
        u.creado_el,
        u.actualizado_el
      FROM ${this.table('usuarios')} u
      LEFT JOIN ${this.table('roles')} r ON r.id = u.id_rol
      WHERE LOWER(u.correo) = ${email.toLowerCase().trim()}
      LIMIT 1
    `);

    if (!items[0]) {
      return null;
    }

    return {
      ...this.toUserSummary(items[0]),
      passwordHash: items[0].contrasena,
    };
  }

  async emailOrUsernameExists(email: string, username: string) {
    const rows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table('usuarios')}
      WHERE LOWER(correo) = ${email.toLowerCase().trim()}
        OR LOWER(usuario) = ${username.toLowerCase().trim()}
    `);

    return Number(rows[0]?.total ?? 0) > 0;
  }

  async createReaderUser(data: {
    firstName: string;
    lastName: string;
    email: string;
    passwordHash: string;
  }) {
    const email = data.email.toLowerCase().trim();
    const baseUsername = this.buildUsername(data.firstName, data.lastName, email);
    const username = await this.buildUniqueUsername(baseUsername);

    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO ${this.table('usuarios')} (
        nombres,
        apellido_paterno,
        apellido_materno,
        usuario,
        contrasena,
        estado,
        id_rol,
        verificado,
        correo
      )
      VALUES (
        ${data.firstName.trim()},
        ${data.lastName.trim()},
        NULL,
        ${username},
        ${data.passwordHash},
        'activo',
        ${3},
        'si',
        ${email}
      )
    `);

    const user = await this.findAuthUserByEmail(email);

    if (!user) {
      throw new Error('No se pudo leer el usuario registrado.');
    }

    return user;
  }

  private buildMaterialQuery(query: MaterialQueryDto) {
    const whereClauses: Prisma.Sql[] = [Prisma.sql`l.estado = 'activo'`];
    const search = query.q?.trim();

    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(Prisma.sql`
        (
          l.titulo LIKE ${pattern}
          OR COALESCE(l.subtitulo, '') LIKE ${pattern}
          OR COALESCE(l.descripcion, '') LIKE ${pattern}
          OR COALESCE(l.isbn, '') LIKE ${pattern}
          OR COALESCE(c.categoria, '') LIKE ${pattern}
          OR COALESCE(author_links.author_names, '') LIKE ${pattern}
        )
      `);
    }

    if (query.category?.trim()) {
      whereClauses.push(Prisma.sql`c.categoria = ${query.category.trim()}`);
    }

    const formatClause = this.buildFormatClause(query.format);
    if (formatClause) {
      whereClauses.push(formatClause);
    }

    const statusClause = this.buildStatusClause(query.status);
    if (statusClause) {
      whereClauses.push(statusClause);
    }

    return {
      baseSelect: this.buildMaterialBaseSelect(),
      baseFrom: this.buildMaterialBaseFrom(),
      whereClause: Prisma.sql`WHERE ${Prisma.join(whereClauses, ' AND ')}`,
    };
  }

  private buildMaterialBaseSelect() {
    return Prisma.sql`
      SELECT
        l.id,
        l.titulo,
        l.subtitulo,
        l.descripcion,
        l.isbn,
        l.fecha_registro,
        l.numero_paginas,
        l.ruta_portada,
        l.ruta_archivo,
        l.estado,
        c.categoria,
        i.nombre AS idioma,
        f.formato,
        e.nombre AS editorial,
        COALESCE(NULLIF(l.autor_corporativo, ''), author_links.author_names, 'Autor no registrado') AS autor
      ${this.buildMaterialBaseFrom()}
    `;
  }

  private buildMaterialBaseFrom() {
    return Prisma.sql`
      FROM ${this.table('libros')} l
      LEFT JOIN ${this.table('categorias')} c ON c.id = l.id_categoria
      LEFT JOIN ${this.table('idiomas')} i ON i.id = l.id_idioma
      LEFT JOIN ${this.table('formatos')} f ON f.id = l.id_formato
      LEFT JOIN ${this.table('editoriales')} e ON e.id = l.id_editorial
      LEFT JOIN (
        SELECT
          source.id_libro,
          GROUP_CONCAT(DISTINCT source.nombre_autor ORDER BY source.nombre_autor SEPARATOR ', ') AS author_names
        FROM (
          SELECT
            l1.id AS id_libro,
            TRIM(CONCAT_WS(' ', a1.nombre, a1.apellido_paterno, a1.apellido_materno, NULLIF(a1.seudonimo, ''))) AS nombre_autor
          FROM ${this.table('libros')} l1
          INNER JOIN ${this.table('autores')} a1 ON a1.id = l1.id_autor
          UNION ALL
          SELECT
            la.id_libro,
            TRIM(CONCAT_WS(' ', a2.nombre, a2.apellido_paterno, a2.apellido_materno, NULLIF(a2.seudonimo, ''))) AS nombre_autor
          FROM ${this.table('libros_autores')} la
          INNER JOIN ${this.table('autores')} a2 ON a2.id = la.id_autor
        ) source
        GROUP BY source.id_libro
      ) author_links ON author_links.id_libro = l.id
    `;
  }

  private buildFormatClause(format?: CatalogFormat) {
    if (!format) {
      return null;
    }

    if (format === CatalogFormat.FISICO) {
      return Prisma.sql`
        LOWER(COALESCE(f.formato, '')) = 'fisico'
        AND COALESCE(l.ruta_archivo, '') = ''
      `;
    }

    if (format === CatalogFormat.PDF) {
      return Prisma.sql`
        (
          LOWER(COALESCE(f.formato, '')) IN ('pdf', 'digital')
          OR COALESCE(l.ruta_archivo, '') <> ''
        )
      `;
    }

    return Prisma.sql`
      LOWER(COALESCE(f.formato, '')) = 'fisico'
      AND COALESCE(l.ruta_archivo, '') <> ''
    `;
  }

  private buildStatusClause(status?: CatalogStatus) {
    if (!status) {
      return null;
    }

    if (status === CatalogStatus.ARCHIVADO) {
      return Prisma.sql`l.estado = 'inactivo'`;
    }

    if (status === CatalogStatus.DIGITAL) {
      return Prisma.sql`
        l.estado = 'activo'
        AND (
          LOWER(COALESCE(f.formato, '')) IN ('pdf', 'digital')
          OR COALESCE(l.ruta_archivo, '') <> ''
        )
      `;
    }

    if (status === CatalogStatus.DISPONIBLE) {
      return Prisma.sql`
        l.estado = 'activo'
        AND NOT (
          LOWER(COALESCE(f.formato, '')) IN ('pdf', 'digital')
          OR COALESCE(l.ruta_archivo, '') <> ''
        )
      `;
    }

    return Prisma.sql`1 = 0`;
  }

  private buildUsersWhere(query: UsersQueryDto) {
    const clauses: Prisma.Sql[] = [];
    const search = query.q?.trim();

    if (search) {
      const pattern = `%${search}%`;
      clauses.push(Prisma.sql`
        (
          u.nombres LIKE ${pattern}
          OR COALESCE(u.apellido_paterno, '') LIKE ${pattern}
          OR COALESCE(u.apellido_materno, '') LIKE ${pattern}
          OR u.usuario LIKE ${pattern}
          OR u.correo LIKE ${pattern}
          OR COALESCE(r.rol, '') LIKE ${pattern}
        )
      `);
    }

    const roleClause = this.buildUserRoleClause(query.role);
    if (roleClause) {
      clauses.push(roleClause);
    }

    const statusClause = this.buildUserStatusClause(query.status);
    if (statusClause) {
      clauses.push(statusClause);
    }

    if (!clauses.length) {
      return Prisma.empty;
    }

    return Prisma.sql`WHERE ${Prisma.join(clauses, ' AND ')}`;
  }

  private buildUserRoleClause(role?: CreateUserRole) {
    if (!role) {
      return null;
    }

    if (role === CreateUserRole.ADMINISTRADOR) {
      return Prisma.sql`LOWER(COALESCE(r.rol, '')) = 'administrador'`;
    }

    if (role === CreateUserRole.BIBLIOTECARIO) {
      return Prisma.sql`LOWER(COALESCE(r.rol, '')) = 'bibliotecario'`;
    }

    if (role === CreateUserRole.ESTUDIANTE) {
      return Prisma.sql`LOWER(COALESCE(r.rol, '')) = 'lector'`;
    }

    return Prisma.sql`LOWER(COALESCE(r.rol, '')) = 'docente'`;
  }

  private buildUserStatusClause(status?: CreateUserStatus) {
    if (!status) {
      return null;
    }

    if (status === CreateUserStatus.ACTIVO) {
      return Prisma.sql`u.estado = 'activo' AND u.verificado = 'si'`;
    }

    if (status === CreateUserStatus.PENDIENTE) {
      return Prisma.sql`u.estado = 'activo' AND u.verificado = 'no'`;
    }

    return Prisma.sql`u.estado IN ('inactivo', 'bloqueado')`;
  }

  private resolveMaterialId(idOrSlug: string) {
    const asNumber = Number(idOrSlug);
    if (Number.isInteger(asNumber) && asNumber > 0) {
      return asNumber;
    }

    const slugMatch = idOrSlug.match(/-(\d+)$/);
    if (!slugMatch) {
      return null;
    }

    return Number(slugMatch[1]);
  }

  private table(name: string) {
    return Prisma.raw(`\`${this.legacyDatabaseName}\`.\`${name}\``);
  }

  private toCatalogMaterial(row: LegacyMaterialRow): LegacyCatalogMaterial {
    const materialId = Number(row.id);
    const format = this.mapLegacyFormat(row.formato, row.ruta_archivo);
    const year = this.extractYear(row.fecha_registro);
    const language = row.idioma?.trim() || 'Espanol';
    const category = row.categoria?.trim() || 'Sin categoria';
    const editorial = row.editorial?.trim() || '';
    const title = row.titulo.trim();

    return {
      id: materialId,
      slug: `${slugify(title)}-${materialId}`,
      title,
      subtitle: row.subtitulo?.trim() || '',
      author: row.autor?.trim() || 'Autor no registrado',
      category,
      year,
      format,
      status: this.mapLegacyStatus(row.estado, format, row.ruta_archivo),
      cover: row.ruta_portada?.trim() || '',
      fileUrl: row.ruta_archivo?.trim() || '',
      location: this.buildLocation(category, row.ruta_archivo),
      isbn: row.isbn?.trim() || '',
      pages: Number(row.numero_paginas ?? 0),
      language,
      summary: row.descripcion?.trim() || 'Sin descripcion registrada.',
      tags: [category, language, editorial, format].filter(Boolean),
    };
  }

  private buildAuthorName(row: Pick<LegacyAuthorRow, 'nombre' | 'apellido_paterno' | 'apellido_materno' | 'seudonimo'>) {
    return (
      row.seudonimo?.trim() ||
      [row.nombre, row.apellido_paterno, row.apellido_materno]
        .filter((value) => value && value.trim())
        .join(' ')
        .trim()
    );
  }

  private toUserSummary(row: LegacyUserRow): LegacyUserSummary {
    const fullName = [row.nombres, row.apellido_paterno, row.apellido_materno]
      .filter((value) => value && value.trim())
      .join(' ')
      .trim();

    return {
      id: Number(row.id),
      fullName: fullName || row.usuario,
      role: this.mapLegacyUserRole(row.rol),
      email: row.correo,
      status: this.mapLegacyUserStatus(row.estado, row.verificado),
      username: row.usuario,
      createdAt: new Date(row.creado_el),
      updatedAt: new Date(row.actualizado_el),
    };
  }

  private async buildUniqueUsername(baseUsername: string) {
    let candidate = baseUsername;
    let suffix = 1;

    while (await this.emailOrUsernameExists('', candidate)) {
      suffix += 1;
      candidate = `${baseUsername}${suffix}`;
    }

    return candidate;
  }

  private buildUsername(firstName: string, lastName: string, email: string) {
    const source = `${firstName}.${lastName}`.trim() || email.split('@')[0] || 'lector';
    const normalized = source
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 42);

    return normalized || 'lector';
  }

  private async ensureLegacyReferenceExists(
    table: 'autores' | 'categorias' | 'editoriales' | 'idiomas' | 'formatos',
    id: number,
    message: string,
  ) {
    const rows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM ${this.table(table)}
      WHERE id = ${id}
    `);

    if (Number(rows[0]?.total ?? 0) === 0) {
      throw new NotFoundException(message);
    }
  }

  private mapLegacyFormat(format: string | null, filePath: string | null) {
    const normalized = format?.trim().toLowerCase() || '';
    const hasFile = Boolean(filePath?.trim());

    if (normalized === 'fisico' && hasFile) {
      return 'MIXTO' as const;
    }

    if (normalized === 'pdf' || normalized === 'digital' || hasFile) {
      return 'PDF' as const;
    }

    return 'FISICO' as const;
  }

  private mapLegacyStatus(legacyStatus: string, format: LegacyCatalogMaterial['format'], filePath: string | null) {
    if (legacyStatus !== 'activo') {
      return 'ARCHIVADO' as const;
    }

    if (format === 'PDF' || Boolean(filePath?.trim())) {
      return 'DIGITAL' as const;
    }

    return 'DISPONIBLE' as const;
  }

  private mapLegacyUserRole(role: string | null) {
    const normalized = role?.trim().toLowerCase();

    if (normalized === 'administrador') {
      return 'ADMINISTRADOR' as const;
    }

    if (normalized === 'bibliotecario') {
      return 'BIBLIOTECARIO' as const;
    }

    if (normalized === 'docente') {
      return 'DOCENTE' as const;
    }

    if (normalized === 'estudiante') {
      return 'ESTUDIANTE' as const;
    }

    return 'LECTOR' as const;
  }

  private mapLegacyUserStatus(status: string, verified: string) {
    if (status === 'activo' && verified === 'si') {
      return 'ACTIVO' as const;
    }

    if (status === 'activo') {
      return 'PENDIENTE' as const;
    }

    return 'SUSPENDIDO' as const;
  }

  private extractYear(value: Date | string | null) {
    if (!value) {
      return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.getFullYear();
  }

  private buildLocation(category: string, filePath: string | null) {
    if (filePath?.trim()) {
      return `Biblioteca digital · ${category}`;
    }

    return category === 'Sin categoria' ? 'Coleccion general' : `Coleccion ${category}`;
  }
}
