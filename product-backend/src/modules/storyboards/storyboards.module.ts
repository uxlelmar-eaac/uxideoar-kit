import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { ScriptsModule } from '../scripts/scripts.module';
import { StudioModule } from '../studio/studio.module';
import { VideosModule } from '../videos/videos.module';
import { StoryboardImagesService } from './application/storyboard-images.service';
import { StoryboardVersionsService } from './application/storyboard-versions.service';
import { StoryboardVideoService } from './application/storyboard-video.service';
import { StoryboardsService } from './application/storyboards.service';
import { StoryboardsController } from './presentation/storyboards.controller';

@Module({
  imports: [AiModule, ScriptsModule, StudioModule, VideosModule],
  controllers: [StoryboardsController],
  providers: [
    StoryboardsService,
    StoryboardImagesService,
    StoryboardVersionsService,
    StoryboardVideoService,
  ],
  exports: [StoryboardsService],
})
export class StoryboardsModule {}
