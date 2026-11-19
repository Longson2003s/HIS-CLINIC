import { Module } from '@nestjs/common';
import { CatalogsController } from './catalogs.controller';
import { CatalogsService } from './catalogs.service';
import { CatalogsImportService } from './catalogs-import.service';

@Module({
  controllers: [CatalogsController],
  providers: [CatalogsService, CatalogsImportService],
  exports: [CatalogsService, CatalogsImportService],
})
export class CatalogsModule {}
