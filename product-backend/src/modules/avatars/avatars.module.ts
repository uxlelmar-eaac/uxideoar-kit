import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AssetsModule } from '../assets/assets.module';
import { RenderModule } from '../render/render.module';
import { AvatarOverlayComposer } from './application/avatar-overlay.composer';
import { AvatarOverlayService } from './application/avatar-overlay.service';
import { PresenterPortraitService } from './application/presenter-portrait.service';
import { AvatarGenerationService } from './application/avatar-generation.service';
import { AvatarQueueWorker } from './application/avatar-queue.worker';
import { AvatarReviewService } from './application/avatar-review.service';
import { AvatarRoutes } from './application/avatar-routes';
import { AvatarShotProcessor } from './application/avatar-shot.processor';
import { AvatarSourcesService } from './application/avatar-sources.service';
import { AvatarsService } from './application/avatars.service';
import { AvatarVisionClient } from './infrastructure/avatar-vision.client';
import { MatteClient } from './infrastructure/matte.client';
import { PresenterPortraitController } from './presentation/presenter-portrait.controller';
import { AvatarOverlayController } from './presentation/avatar-overlay.controller';
import { AvatarGenerationController } from './presentation/avatar-generation.controller';
import { AvatarsController } from './presentation/avatars.controller';

/** Visual-only characters for stop motion over finished videos (PLAN-AVATARS, ADR-004). */
@Module({
  imports: [AiModule, AssetsModule, RenderModule],
  controllers: [
    AvatarGenerationController,
    AvatarsController,
    AvatarOverlayController,
    PresenterPortraitController,
  ],
  providers: [
    AvatarsService,
    AvatarGenerationService,
    AvatarReviewService,
    AvatarSourcesService,
    AvatarRoutes,
    AvatarShotProcessor,
    AvatarQueueWorker,
    AvatarVisionClient,
    AvatarOverlayComposer,
    AvatarOverlayService,
    PresenterPortraitService,
    { provide: MatteClient, useValue: new MatteClient() },
  ],
  exports: [AvatarsService, MatteClient],
})
export class AvatarsModule {}
