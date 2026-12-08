import { Module } from '@nestjs/common';
import { LibraryDuplicateService } from './application/library-duplicate.service';
import { LibraryFoldersService } from './application/library-folders.service';
import { LibraryFolderRepository } from './infrastructure/library-folder.repository';
import { LibraryController } from './presentation/library.controller';

/** Nested folders and shared item actions for every studio section's library. */
@Module({
  controllers: [LibraryController],
  providers: [
    LibraryFolderRepository,
    LibraryFoldersService,
    LibraryDuplicateService,
  ],
})
export class LibraryModule {}
