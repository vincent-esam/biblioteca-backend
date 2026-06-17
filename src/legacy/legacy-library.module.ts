import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { LegacyLibraryService } from './legacy-library.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [LegacyLibraryService],
  exports: [LegacyLibraryService],
})
export class LegacyLibraryModule {}
