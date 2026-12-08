import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { LibraryDuplicateService } from '../application/library-duplicate.service';
import { LibraryFoldersService } from '../application/library-folders.service';
import {
  CreateLibraryFolderDto,
  UpdateLibraryFolderDto,
  UpdateLibraryItemDto,
} from './library.dto';

/**
 * Folders and item actions shared by every studio section
 * (`research`, `scripts`, `audio-tracks`, `storyboards`, `videos`, `brand-kits`, `presenters`).
 */
@ApiTags('library')
@Controller('library')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class LibraryController {
  constructor(
    private readonly folders: LibraryFoldersService,
    private readonly duplicates: LibraryDuplicateService,
  ) {}

  @Get('folders/:section')
  @ApiOperation({
    summary: "The section's folders and where each item is filed",
  })
  list(@CurrentUser('sub') userId: number, @Param('section') section: string) {
    return this.folders.list(userId, section);
  }

  @Post('folders/:section')
  create(
    @CurrentUser('sub') userId: number,
    @Param('section') section: string,
    @Body() dto: CreateLibraryFolderDto,
  ) {
    return this.folders.create(userId, section, dto.name, dto.parentId ?? null);
  }

  @Patch('folders/:section/:folderId')
  update(
    @CurrentUser('sub') userId: number,
    @Param('section') section: string,
    @Param('folderId') folderId: string,
    @Body() dto: UpdateLibraryFolderDto,
  ) {
    return this.folders.update(userId, section, folderId, dto);
  }

  @Delete('folders/:section/:folderId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a folder; its items stay, unfiled' })
  remove(
    @CurrentUser('sub') userId: number,
    @Param('section') section: string,
    @Param('folderId') folderId: string,
  ): Promise<void> {
    return this.folders.remove(userId, section, folderId);
  }

  @Patch('items/:section/:itemId')
  @ApiOperation({ summary: 'Move an item to a folder or rename it' })
  updateItem(
    @CurrentUser('sub') userId: number,
    @Param('section') section: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateLibraryItemDto,
  ) {
    return this.folders.updateItem(userId, section, itemId, dto);
  }

  @Post('items/:section/:itemId/duplicate')
  duplicate(
    @CurrentUser('sub') userId: number,
    @Param('section') section: string,
    @Param('itemId') itemId: string,
  ) {
    return this.duplicates.duplicate(userId, section, itemId);
  }
}
