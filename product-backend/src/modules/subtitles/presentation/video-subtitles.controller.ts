import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { SubtitleEmphasisService } from '../application/subtitle-emphasis.service';
import { VideoSubtitlesService } from '../application/video-subtitles.service';
import { SubtitlesMigrationInterceptor } from '../infrastructure/subtitle-migration';

export class VideoSubtitlesDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  styleId?: string | null;

  /** Burn switch of the video; null follows the style. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsBoolean()
  burn?: boolean | null;

  /** `[{ fromCue, toCue, styleId }]`, checked by the service. */
  @IsOptional()
  ranges?: unknown;
}

export class EmphasisDto {
  @IsUUID()
  renderJobId!: string;

  /** Hand marks `{ cueIndex: [wordIndex] }`; absent asks the AI. */
  @IsOptional()
  marks?: unknown;
}

/** Subtitles of one video: style, ranges, emphasis and «Reaplicar». */
@ApiTags('subtitles')
@Controller()
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(SubtitlesMigrationInterceptor)
@RequiresModule('studio')
export class VideoSubtitlesController {
  constructor(
    private readonly videos: VideoSubtitlesService,
    private readonly emphasis: SubtitleEmphasisService,
  ) {}

  @Get('subtitle-videos')
  @ApiOperation({
    summary: 'Videos with a finished render, for «Subtítulos de tus videos»',
  })
  list(@CurrentUser('sub') userId: number) {
    return this.videos.videosWithRenders(userId);
  }

  @Get('videos/:id/subtitles')
  get(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.videos.get(userId, id);
  }

  @Put('videos/:id/subtitles')
  @ApiOperation({
    summary:
      'Main style (null: the kit or Clásico) and ranges of cues with another style',
  })
  put(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VideoSubtitlesDto,
  ) {
    return this.videos.put(userId, id, dto);
  }

  @Post('videos/:id/subtitles/reapply')
  reapply(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.videos.reapply(userId, id);
  }

  @Get('videos/:id/subtitles/emphasis/:renderJobId')
  emphasisState(
    @CurrentUser('sub') userId: number,
    @Param('renderJobId', ParseUUIDPipe) renderJobId: string,
  ) {
    return this.emphasis.state(userId, renderJobId);
  }

  @Post('videos/:id/subtitles/emphasis')
  @ApiOperation({
    summary:
      'Key words by the connected text AI (cached by text), or hand marks with `marks`',
  })
  markEmphasis(@CurrentUser('sub') userId: number, @Body() dto: EmphasisDto) {
    return dto.marks === undefined
      ? this.emphasis.suggest(userId, dto.renderJobId)
      : this.emphasis.setMarks(userId, dto.renderJobId, dto.marks);
  }
}
