import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Public } from '../../auth/security/decorators/public.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { SubtitleFontsService } from '../application/subtitle-fonts.service';
import { SubtitlesMigrationInterceptor } from '../infrastructure/subtitle-migration';

const FONT_HEADERS = {
  'Content-Type': 'font/ttf',
  'Cache-Control': 'public, max-age=604800, immutable',
};

/** Catalog files are public (open licences): the browser preview loads them without a session. */
@ApiTags('subtitles')
@Controller('subtitle-fonts/catalog')
export class SubtitleCatalogFontsController {
  constructor(private readonly fonts: SubtitleFontsService) {}

  @Get(':font/:file')
  @Public()
  file(
    @Param('font') font: string,
    @Param('file') file: string,
    @Res({ passthrough: true }) response: Response,
  ): StreamableFile {
    const path = this.fonts.catalogFilePath(`${font}/${file}`);
    response.set(FONT_HEADERS);
    return new StreamableFile(createReadStream(path));
  }
}

@ApiTags('subtitles')
@Controller('subtitle-fonts')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(SubtitlesMigrationInterceptor)
@RequiresModule('studio')
export class SubtitleFontsController {
  constructor(private readonly fonts: SubtitleFontsService) {}

  @Get()
  @ApiOperation({ summary: 'Catalog fonts and the user fonts, with file URLs' })
  list(@CurrentUser('sub') userId: number) {
    return this.fonts.list(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Upload a .ttf/.otf (raw body, ≤ 5 MB, ?rightsAck=true)',
  })
  upload(
    @CurrentUser('sub') userId: number,
    @Query('rightsAck') rightsAck: string | undefined,
    @Req() request: Request,
  ) {
    const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    return this.fonts.upload(userId, body, rightsAck === 'true');
  }

  @Get(':id/file')
  async file(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const path = await this.fonts.userFilePath(userId, id);
    response.set({
      ...FONT_HEADERS,
      'Cache-Control': 'private, max-age=86400',
    });
    return new StreamableFile(createReadStream(path));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.fonts.remove(userId, id);
  }
}
