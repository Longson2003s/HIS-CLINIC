import { Module } from '@nestjs/common';
import { OpticalCatalogController } from './optical-catalog.controller';
import { OpticalCatalogService } from './optical-catalog.service';
import { OpticalOrdersController } from './optical-orders.controller';
import { OpticalOrdersService } from './optical-orders.service';

@Module({
  controllers: [OpticalCatalogController, OpticalOrdersController],
  providers: [OpticalCatalogService, OpticalOrdersService],
  exports: [OpticalCatalogService, OpticalOrdersService],
})
export class OpticalModule {}
