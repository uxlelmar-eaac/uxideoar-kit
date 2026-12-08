import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { SubtitleStylesService } from '../application/subtitle-styles.service';
import { VideoSubtitlesService } from '../application/video-subtitles.service';
import { SubtitlesMigrationInterceptor } from '../infrastructure/subtitle-migration';
import { KitSubtitleStyleDto, SubtitleStyleDto } from './subtitle-styles.dto';

/** Gallery of subtitle styles (PLAN-SUBTITULOS phase 4). */
@ApiTags('subtitles')
@Controller('subtitle-styles')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(SubtitlesMigrationInterceptor)
@RequiresModule('studio')
export class SubtitleStylesController {
  constructor(
    private readonly styles: SubtitleStylesService,
    private readonly videos: VideoSubtitlesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'System and own styles (archived ones with ?archived=true)',
  })
  list(
    @CurrentUser('sub') userId: number,
    @Query('archived') archived?: string,
  ) {
    return this.styles.list(userId, archived === 'true');
  }

  /** Declared before `:id`. */
  @Get('kits/:kitId')
  kitStyle(
    @CurrentUser('sub') userId: number,
    @Param('kitId', ParseUUIDPipe) kitId: string,
  ) {
    return this.styles.kitStyle(userId, kitId);
  }

  @Put('kits/:kitId')
  @ApiOperation({ summary: 'Default subtitle style of a brand kit' })
  setKitStyle(
    @CurrentUser('sub') userId: number,
    @Param('kitId', ParseUUIDPipe) kitId: string,
    @Body() dto: KitSubtitleStyleDto,
  ) {
    return this.styles.setKitStyle(userId, kitId, dto.styleId);
  }

  @Get(':id')
  get(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.styles.get(userId, id);
  }

  @Post()
  create(@CurrentUser('sub') userId: number, @Body() dto: SubtitleStyleDto) {
    return this.styles.create(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Rename, edit or archive; a system style becomes a personal copy',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubtitleStyleDto,
  ) {
    return this.styles.update(userId, id, dto);
  }

  @Post(':id/duplicate')
  duplicate(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.styles.duplicate(userId, id);
  }

  @Post(':id/reset')
  @ApiOperation({
    summary: 'Back to the system style an edited copy came from',
  })
  reset(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.styles.reset(userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.styles.remove(userId, id);
  }

  @Get(':id/usage')
  usage(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.videos.usage(userId, id);
  }

  @Post(':id/reapply')
  @ApiOperation({
    summary:
      '«Reaplicar en N videos»: queue the final subtitle pass of every video using it',
  })
  reapply(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.videos.reapplyStyle(userId, id);
  }
}
