import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { AssetService, type AssetView } from '../application/asset.service';
import {
  AssetLibraryService,
  type AssetFolderView,
  type LibraryAssetView,
} from '../application/asset-library.service';
import { RateLimit } from 'nestjs-rate-limiter';
import { UPLOAD_RATE_LIMIT } from '../../../common/security/costly-rate-limits';

/**
 * The library of images. Uploads arrive as a raw body (`express.raw` is wired
 * for this path only), so a 5 MB photo does not become a 7 MB JSON payload.
 * Edits, bulk actions and folders are plain JSON.
 */
@ApiTags('assets')
@Controller('assets')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class AssetController {
  constructor(
    private readonly assetService: AssetService,
    private readonly library: AssetLibraryService,
  ) {}

  @Get()
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Everything in this user library, with its use, tags and repeats' })
  list(@CurrentUser('sub') userId: number): Promise<LibraryAssetView[]> {
    return this.library.list(userId);
  }

  @Post()
  @RateLimit(UPLOAD_RATE_LIMIT)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Upload one image as a raw body' })
  upload(
    @CurrentUser('sub') userId: number,
    @Headers('x-asset-name') name: string | undefined,
    @Body() body: Buffer,
  ): Promise<AssetView> {
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body ?? ''));
    return this.assetService.store(userId, bytes, name ?? 'imagen');
  }

  @Post('bulk')
  @HttpCode(200)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Move, favourite, tag or delete several files' })
  bulk(@CurrentUser('sub') userId: number, @Body() body: Record<string, unknown>): Promise<{ affected: number }> {
    return this.library.bulk(userId, body ?? {});
  }

  @Get('folders')
  @RequiresModule('assets')
  @ApiOperation({ summary: 'The user library folders with their file count' })
  folders(@CurrentUser('sub') userId: number): Promise<AssetFolderView[]> {
    return this.library.listFolders(userId);
  }

  @Post('folders')
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Create a library folder' })
  createFolder(@CurrentUser('sub') userId: number, @Body() body: { name?: unknown }): Promise<AssetFolderView> {
    return this.library.createFolder(userId, body?.name);
  }

  @Patch('folders/:folderId')
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Rename a library folder' })
  renameFolder(
    @CurrentUser('sub') userId: number,
    @Param('folderId') folderId: string,
    @Body() body: { name?: unknown },
  ): Promise<AssetFolderView> {
    return this.library.renameFolder(userId, folderId, body?.name);
  }

  @Delete('folders/:folderId')
  @HttpCode(204)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Delete a folder; its files stay in the library' })
  removeFolder(@CurrentUser('sub') userId: number, @Param('folderId') folderId: string): Promise<void> {
    return this.library.removeFolder(userId, folderId);
  }

  @Get(':id/content')
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Stream one image' })
  async content(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const { bytes, record } = await this.assetService.content(userId, Number(id));
    response.set({
      'Content-Type': record.mimeType,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(bytes);
  }

  @Patch(':id')
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Rename, favourite, tag or move one file' })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Record<string, unknown>,
  ): Promise<AssetView> {
    return this.library.update(userId, id, body ?? {});
  }

  @Delete(':id')
  @HttpCode(204)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Forget one image and its file' })
  remove(@CurrentUser('sub') userId: number, @Param('id') id: string): Promise<void> {
    return this.assetService.remove(userId, Number(id));
  }
}
