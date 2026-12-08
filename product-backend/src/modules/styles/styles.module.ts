import { Module } from '@nestjs/common';
import { StyleCatalogService } from './application/style-catalog.service';
import { UserStyleRepository } from './infrastructure/user-style.repository';
import { StyleCatalogController } from './presentation/style-catalog.controller';

@Module({
  controllers: [StyleCatalogController],
  providers: [StyleCatalogService, UserStyleRepository],
  exports: [StyleCatalogService],
})
export class StylesModule {}
