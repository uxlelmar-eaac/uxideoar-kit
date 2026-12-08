import { SubtitlesCoreModule } from '../subtitles/subtitles-core.module';
import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AssetsModule } from '../assets/assets.module';
import { NarrationPrepass } from './application/narration-prepass';
import { StylesModule } from '../styles/styles.module';
import { AudioTrackSource } from './application/audio-track-source';
import { RenderJobService } from './application/render-job.service';
import { RenderJobWorker } from './application/render-job.worker';
import { SceneAnimator } from './application/scene-animator';
import { SceneClipPrefetch } from './application/scene-clip-prefetch';
import { RenderRetention } from './application/render-retention';
import { RenderJobRecovery } from './application/render-job-recovery';
import { RenderJobRecoveryRepository } from './infrastructure/render-job-recovery.repository';
import { ScriptDraftService } from './application/script-draft.service';
import { ScriptContextResolver } from './application/script-context.resolver';
import { RenderVideoLayers } from './application/render-video-layers';
import { StudioRenderDefaults } from './application/studio-render-defaults.service';
import {
  EdgeTtsVoiceEngine,
  VOICE_ENGINE,
} from './infrastructure/edge-tts.voice-engine';
import {
  FfmpegRenderEngine,
  RENDER_ENGINE,
} from './infrastructure/ffmpeg-render-engine';
import { AssetBackgrounds } from './infrastructure/asset-backgrounds';
import { JobProcessRegistry } from './infrastructure/process-runner';
import { RenderJobRepository } from './infrastructure/render-job.repository';
import { RenderJobController } from './presentation/render-job.controller';
import { LibraryVoiceEngine } from '../voices/infrastructure/library-voice.engine';
import { LocalCloneClient } from '../voices/infrastructure/local-clone.client';
import { ScriptDraftController } from './presentation/script-draft.controller';

@Module({
  imports: [AiModule, AssetsModule, StylesModule, SubtitlesCoreModule],
  controllers: [RenderJobController, ScriptDraftController],
  providers: [
    JobProcessRegistry,
    RenderJobService,
    AudioTrackSource,
    RenderJobRepository,
    AssetBackgrounds,
    NarrationPrepass,
    SceneAnimator,
    SceneClipPrefetch,
    RenderJobWorker,
    RenderRetention,
    RenderJobRecoveryRepository,
    {
      provide: RenderJobRecovery,
      inject: [RenderJobRecoveryRepository],
      useFactory: (repository: RenderJobRecoveryRepository) =>
        new RenderJobRecovery(repository),
    },
    ScriptDraftService,
    ScriptContextResolver,
    StudioRenderDefaults,
    RenderVideoLayers,
    { provide: RENDER_ENGINE, useClass: FfmpegRenderEngine },
    EdgeTtsVoiceEngine,
    { provide: LocalCloneClient, useFactory: () => new LocalCloneClient() },
    LibraryVoiceEngine,
    // Catalog voices go to edge-tts; library voices (`lib:<id>`) add cloning and adjustments.
    { provide: VOICE_ENGINE, useExisting: LibraryVoiceEngine },
  ],
  exports: [
    RenderJobService,
    RenderVideoLayers,
    ScriptDraftService,
    SceneAnimator,
    SceneClipPrefetch,
    VOICE_ENGINE,
    LibraryVoiceEngine,
    LocalCloneClient,
  ],
})
export class RenderModule {}
