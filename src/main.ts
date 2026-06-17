import { mkdirSync } from 'fs';
import { join } from 'path';
import { execSync } from 'child_process';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

function ensurePortAvailable(port: number) {
  try {
    const pids =
      process.platform === 'win32'
        ? Array.from(
            new Set(
              execSync(`netstat -ano -p tcp | findstr :${port}`, {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
              })
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .filter((line) => /\sLISTENING\s/i.test(line))
                .map((line) => {
                  const parts = line.split(/\s+/);
                  return Number(parts[parts.length - 1]);
                })
                .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid),
            ),
          )
        : Array.from(
            new Set(
              execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
              })
                .split(/\r?\n/)
                .map((value) => Number(value.trim()))
                .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid),
            ),
          );

    for (const pid of pids) {
      if (process.platform === 'win32') {
        execSync(`taskkill /PID ${pid} /F`, {
          stdio: ['ignore', 'ignore', 'ignore'],
        });
      } else {
        process.kill(pid, 'SIGKILL');
      }
    }
  } catch {
    // Puerto libre o sin herramientas del sistema disponibles.
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const frontendOrigins = (configService.get<string>('FRONTEND_URL') ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const storageRoot = join(process.cwd(), 'storage');

  mkdirSync(storageRoot, { recursive: true });

  app.setGlobalPrefix('api');
  app.use(
    helmet({
      crossOriginResourcePolicy: {
        policy: 'cross-origin',
      },
      frameguard: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          fontSrc: ["'self'", 'https:', 'data:'],
          formAction: ["'self'"],
          frameAncestors: ["'self'", ...frontendOrigins],
          imgSrc: ["'self'", 'data:', 'https:'],
          objectSrc: ["'none'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
          upgradeInsecureRequests: [],
        },
      },
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use('/storage', (request, response, next) => {
    const origin = request.headers.origin;

    if (origin && frontendOrigins.includes(origin)) {
      response.header('Access-Control-Allow-Origin', origin);
      response.header('Vary', 'Origin');
    }

    response.header('Access-Control-Allow-Credentials', 'true');
    next();
  });
  app.use('/storage', express.static(storageRoot));
  app.enableCors({
    origin: frontendOrigins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const port = configService.get<number>('PORT') ?? 3001;
  ensurePortAvailable(port);

  await app.listen(port);
}
bootstrap();
