import { Module } from '@nestjs/common';
import { AssetLibraryService } from './application/asset-library.service';
import { AssetService } from './application/asset.service';
import { AssetUsageReader } from './application/asset-usage.reader';
import { AssetFolderRepository } from './infrastructure/asset-folder.repository';
import { AssetRepository } from './infrastructure/asset.repository';
import { AssetController } from './presentation/asset.controller';

@Module({
  controllers: [AssetController],
  providers: [AssetService, AssetRepository, AssetLibraryService, AssetFolderRepository, AssetUsageReader],
  exports: [AssetService],
})
export class AssetsModule {}
