import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AssetService, type AssetView } from '../../assets/application/asset.service';
import { AiVideoCredentials } from './ai-video-credentials';
import {
  VideoGenerationRuleViolationError,
  assertMotionPrompt,
  clipNameFromPrompt,
  clipSecondsFor,
  videoAspectFor,
  videoModelFor,
  type VideoProviderId,
} from '../domain/video-generation';
import type { ImageOrientation } from '../domain/image-generation';
import {
  VideoGenerationClient,
  VideoGenerationRequestError,
} from '../infrastructure/video-generation.client';

export interface AnimateStillInput {
  readonly sourceAssetId: number;
  /**
   * Image to animate instead of the asset's own bytes: the last frame of the
   * shot before, so the new clip continues it. The asset still names the scene.
   */
  readonly frame?: { readonly bytes: Buffer; readonly mimeType: string } | null;
  readonly prompt: string;
  readonly orientation: ImageOrientation;
  readonly seconds?: number | null;
  /** Preferred provider; another connected one is used when it is missing. */
  readonly providerId?: VideoProviderId | null;
  readonly signal?: AbortSignal;
}

export interface AnimatedStill {
  readonly asset: AssetView;
  readonly providerId: VideoProviderId;
  readonly model: string;
  readonly seconds: number;
  /** Null when the provider does not say (the cloud ones deliver about 24 fps). */
  readonly framesPerSecond: number | null;
}

/** Spends the user's own video key and stores the clip in their library. */
@Injectable()
export class VideoGenerationService {
  constructor(
    private readonly connections: AiVideoCredentials,
    private readonly assets: AssetService,
    private readonly client: VideoGenerationClient,
  ) {}

  /** Connected clip providers, for the panel and to pick one before rendering. */
  providers(userId: number): Promise<VideoProviderId[]> {
    return this.connections.providers(userId);
  }

  async animate(userId: number, input: AnimateStillInput): Promise<AnimatedStill> {
    let prompt: string;
    try {
      prompt = assertMotionPrompt(input.prompt);
    } catch (error) {
      if (error instanceof VideoGenerationRuleViolationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
    const credentials = await this.connections.credentialsFor(userId, input.providerId ?? null);
    if (!credentials) {
      throw new ServiceUnavailableException('Conecta una clave de Grok o Gemini (o configura el worker GPU) para animar escenas.');
    }
    const { bytes: image, mimeType } = await this.sourceImage(userId, input);
    const seconds = clipSecondsFor(input.seconds);
    try {
      const clip = await this.client.generate(
        credentials,
        {
          image,
          mimeType,
          prompt,
          seconds,
          aspectRatio: videoAspectFor(input.orientation),
        },
        input.signal,
      );
      const asset = await this.assets.store(userId, clip.bytes, clipNameFromPrompt(prompt), {
        origin: 'ai_clip',
        prompt,
      });
      return {
        asset,
        providerId: credentials.providerId,
        model: videoModelFor(credentials.providerId),
        seconds: clip.seconds ?? seconds,
        framesPerSecond: clip.framesPerSecond ?? null,
      };
    } catch (error) {
      if (error instanceof VideoGenerationRequestError || error instanceof VideoGenerationRuleViolationError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  /** The still of the asset, or the frame the caller passed; the asset must be the caller's image either way. */
  private async sourceImage(userId: number, input: AnimateStillInput): Promise<{ bytes: Buffer; mimeType: string }> {
    const { bytes, record } = await this.assets.content(userId, input.sourceAssetId);
    if (record.kind !== 'IMAGE') {
      throw new BadRequestException('Solo se animan imágenes.');
    }
    return input.frame ? { bytes: input.frame.bytes, mimeType: input.frame.mimeType } : { bytes, mimeType: record.mimeType };
  }
}
