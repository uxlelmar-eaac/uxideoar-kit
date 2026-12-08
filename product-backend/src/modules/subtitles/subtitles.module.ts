import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RenderModule } from '../render/render.module';
import { SubtitleBackfillService } from './application/subtitle-backfill.service';
import { SubtitleEmphasisService } from './application/subtitle-emphasis.service';
import { SubtitleFontsService } from './application/subtitle-fonts.service';
import { SubtitleReapplyQueue } from './application/subtitle-reapply.queue';
import { SubtitleStylesService } from './application/subtitle-styles.service';
import { VideoSubtitlesService } from './application/video-subtitles.service';
import {
  SubtitleCatalogFontsController,
  SubtitleFontsController,
} from './presentation/subtitle-fonts.controller';
import { SubtitleStylesController } from './presentation/subtitle-styles.controller';
import { VideoSubtitlesController } from './presentation/video-subtitles.controller';
import { SubtitlesCoreModule } from './subtitles-core.module';

/** Subtitle styles, fonts, per-video settings, emphasis and reapply (PLAN-SUBTITULOS). */
@Module({
  imports: [AiModule, RenderModule, SubtitlesCoreModule],
  controllers: [
    SubtitleCatalogFontsController,
    SubtitleFontsController,
    SubtitleStylesController,
    VideoSubtitlesController,
  ],
  providers: [
    SubtitleStylesService,
    SubtitleFontsService,
    SubtitleEmphasisService,
    SubtitleReapplyQueue,
    VideoSubtitlesService,
    SubtitleBackfillService,
  ],
})
export class SubtitlesModule {}
