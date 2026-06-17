# Biblioteca ESAM API

Backend NestJS + Prisma para la demo de Biblioteca ESAM.

## Variables de entorno

Usa `.env.example` como base.

- `DATABASE_URL`: conexion MySQL usada por Prisma y por las consultas raw del backend.
- `LEGACY_DATABASE_NAME`: nombre de la base donde viven las tablas legacy (`libros`, `usuarios`, `autores`, `categorias`, etc.).
- `FRONTEND_URL`: origen permitido por CORS. Acepta varios valores separados por coma.
- `JWT_SECRET`: secreto para firmar tokens.
- `JWT_EXPIRES_IN`: tiempo de vida del token.
- `PORT`: puerto interno del servicio. En Railway puedes dejar `3001`; la plataforma inyecta `PORT` para el contenedor.

## Desarrollo local

```bash
npm install
npm run prisma:generate
npm run db:push
npm run start:dev
```

Healthcheck local:

```text
http://localhost:3001/api/health
```

## Docker

Construir la imagen:

```bash
docker build -t biblioteca-esam-api .
```

Ejecutar la imagen:

```bash
docker run --rm -p 3001:3001 --env-file .env biblioteca-esam-api
```

## Demo en Railway

### 1. Crear servicios

En el mismo proyecto de Railway:

1. Crea un servicio desde este repo `biblioteca-esam-api`.
2. Agrega un servicio MySQL.

Este backend sigue dependiendo de tablas legacy para catalogo, autores, categorias, usuarios y auth. La parte Prisma convive con eso sin problema porque usa tablas nuevas como `users`, `materials`, `reader_highlights`, etc., mientras la capa legacy consulta tablas como `usuarios`, `libros`, `autores` y `categorias`.

### 2. Variables del backend

En el servicio del backend configura, como minimo:

```env
DATABASE_URL=${{MySQL.MYSQL_URL}}
LEGACY_DATABASE_NAME=${{MySQL.MYSQLDATABASE}}
FRONTEND_URL=https://tu-frontend.vercel.app
JWT_SECRET=pon-aqui-un-secreto-largo
JWT_EXPIRES_IN=7d
PORT=3001
```

Reemplaza `MySQL` por el nombre real de tu servicio MySQL en Railway si es distinto.

Si quieres permitir tambien un dominio preview de Vercel, puedes usar varios origenes:

```env
FRONTEND_URL=https://tu-frontend.vercel.app,https://tu-preview.vercel.app
```

### 3. Base de datos para la demo

La forma mas simple para esta demo es usar una sola base MySQL en Railway:

1. Importa el dump legacy dentro de la base `MYSQLDATABASE` del servicio MySQL.
2. Deja `LEGACY_DATABASE_NAME` apuntando a esa misma base.
3. Luego ejecuta una sola vez:

```bash
npm run db:push
```

`db:push` agregara las tablas Prisma a la misma base sin cambiar los nombres de las tablas legacy que ya usa el proyecto.

### 4. Archivos PDF y portadas

El backend guarda uploads en `./storage` y los expone por `/storage`.

Para que sobrevivan reinicios y redeploys en Railway, adjunta un Volume al servicio backend con mount path:

```text
/app/storage
```

Eso calza con `process.cwd()/storage` dentro del contenedor actual.

Ojo con los materiales viejos: hoy la base legacy mezcla rutas como `storage/materials/...` con otras como `uploads/portadas/...`. Las primeras pueden vivir bien en el backend nuevo; las segundas necesitan que migres esos archivos a un host publico o que normalices esas rutas antes de la demo.

### 5. Networking y healthcheck

- Genera un dominio publico para el backend en Railway.
- Usa `/api/health` como healthcheck.

Este repo ya incluye `railway.json` para dejar ese healthcheck fijo al desplegar.

## Notas utiles para la demo

- Railway no persiste el filesystem del servicio entre despliegues a menos que adjuntes un Volume.
- El catalogo principal actual sale de la capa legacy, no de Prisma.
- Si cambias variables en Railway, aplica el cambio desplegando la nueva revision.
