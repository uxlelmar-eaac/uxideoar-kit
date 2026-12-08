import { Module } from '@nestjs/common';
import { RenderModule } from '../render/render.module';
import { CreativeProfileService } from './application/creative-profile.service';
import { PresentersService } from './application/presenters.service';
import { SceneRewriteService } from './application/scene-rewrite.service';
import {
  CreativeController,
  PresentersController,
} from './presentation/creative.controller';

/** Niche, per-format templates, digital presenters and fine scene edits. */
@Module({
  imports: [RenderModule],
  controllers: [CreativeController, PresentersController],
  providers: [CreativeProfileService, PresentersService, SceneRewriteService],
  exports: [CreativeProfileService, PresentersService],
})
export class CreativeModule {}
