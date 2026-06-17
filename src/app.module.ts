import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CatalogModule } from './catalog/catalog.module';
import { MaterialsModule } from './materials/materials.module';
import { AuthorsModule } from './authors/authors.module';
import { CategoriesModule } from './categories/categories.module';
import { ShelfModule } from './shelf/shelf.module';
import { LoansModule } from './loans/loans.module';
import { ReaderModule } from './reader/reader.module';
import { LegacyLibraryModule } from './legacy/legacy-library.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    LegacyLibraryModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    MaterialsModule,
    AuthorsModule,
    CategoriesModule,
    ShelfModule,
    LoansModule,
    ReaderModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
