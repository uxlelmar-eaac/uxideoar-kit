import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AssetsModule } from '../assets/assets.module';
import { RenderModule } from '../render/render.module';
import { StudioModule } from '../studio/studio.module';
import { AudioGeneratorService } from './application/audio-generator.service';
import { AudioRunTickets } from './application/audio-run-tickets';
import { AudioMixerService } from './application/audio-mixer.service';
import { AudioSoundService } from './application/audio-sound.service';
import { AudioTracksService } from './application/audio-tracks.service';
import { AudioVersionsService } from './application/audio-versions.service';
import { AudioTracksController } from './presentation/audio-tracks.controller';

@Module({
  imports: [AiModule, AssetsModule, RenderModule, StudioModule],
  controllers: [AudioTracksController],
  providers: [
    AudioRunTickets,
    AudioTracksService,
    AudioGeneratorService,
    AudioMixerService,
    AudioSoundService,
    AudioVersionsService,
  ],
  exports: [AudioTracksService],
})
export class AudioTracksModule {}
