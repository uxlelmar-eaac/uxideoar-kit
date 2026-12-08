import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AuditModule } from '../audit/audit.module';
import {
  AI_FETCH,
  AiConnectionService,
  GOOGLE_OAUTH,
} from './application/ai-connection.service';
import { AiImageCredentials } from './application/ai-image-credentials';
import { AiVideoCredentials } from './application/ai-video-credentials';
import { AudioGenerationService } from './application/audio-generation.service';
import { ImageGenerationService } from './application/image-generation.service';
import { AiConnectionRepository } from './infrastructure/ai-connection.repository';
import { ElevenLabsClient } from './infrastructure/elevenlabs.client';
import {
  GoogleOAuthClient,
  googleOAuthConfig,
} from './infrastructure/google-oauth.client';
import { ImageGenerationClient } from './infrastructure/image-generation.client';
import { SecretCipher } from './infrastructure/secret-cipher';
import { VideoGenerationClient } from './infrastructure/video-generation.client';
import { VideoGenerationService } from './application/video-generation.service';
import { SubscriptionAgents } from './infrastructure/subscription-agents';
import { AiAudioController } from './presentation/ai-audio.controller';
import { AiOAuthCallbackController } from './presentation/ai-oauth-callback.controller';
import { AiController } from './presentation/ai.controller';

@Module({
  imports: [AssetsModule, AuditModule],
  controllers: [AiController, AiAudioController, AiOAuthCallbackController],
  providers: [
    AiConnectionService,
    AiConnectionRepository,
    AiVideoCredentials,
    AiImageCredentials,
    AudioGenerationService,
    { provide: ElevenLabsClient, useValue: new ElevenLabsClient() },
    ImageGenerationService,
    ImageGenerationClient,
    VideoGenerationService,
    { provide: VideoGenerationClient, useValue: new VideoGenerationClient() },
    SubscriptionAgents,
    { provide: AI_FETCH, useValue: fetch },
    {
      provide: GOOGLE_OAUTH,
      useFactory: () => {
        const config = googleOAuthConfig();
        return config ? new GoogleOAuthClient(config) : null;
      },
    },
    {
      provide: SecretCipher,
      useFactory: () => new SecretCipher(process.env.AI_SECRET_KEY ?? ''),
    },
  ],
  exports: [
    AiConnectionService,
    AiImageCredentials,
    ImageGenerationService,
    AudioGenerationService,
    VideoGenerationService,
  ],
})
export class AiModule {}
