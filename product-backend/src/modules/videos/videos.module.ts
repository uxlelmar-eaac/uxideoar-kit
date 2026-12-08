import { SubtitlesCoreModule } from '../subtitles/subtitles-core.module';
import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RenderModule } from '../render/render.module';
import { BrandKitsService } from './application/brand-kits.service';
import { VideoRenderService } from './application/video-render.service';
import { VideoSceneClipsService } from './application/video-scene-clips.service';
import { VideoToolsService } from './application/video-tools.service';
import { VideosService } from './application/videos.service';
import { SocialExportService } from './application/social-export.service';
import { SocialExportController } from './presentation/social-export.controller';
import {
  BrandKitsController,
  VideosController,
} from './presentation/videos.controller';

@Module({
  imports: [AiModule, RenderModule, SubtitlesCoreModule],
  controllers: [SocialExportController, VideosController, BrandKitsController],
  providers: [
    VideosService,
    VideoRenderService,
    VideoToolsService,
    VideoSceneClipsService,
    BrandKitsService,
    SocialExportService,
  ],
  exports: [VideosService],
})
export class VideosModule {}
