import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AssetService, type AssetView } from '../../assets/application/asset.service';
import { AiConnectionService } from './ai-connection.service';
import {
  ImageGenerationRuleViolationError,
  assertImagePrompt,
  imageNameFromPrompt,
  type ImageOrientation,
} from '../domain/image-generation';
import {
  ImageGenerationClient,
  ImageGenerationRequestError,
} from '../infrastructure/image-generation.client';

/** Spends the user's own image key and stores the still in their library. */
@Injectable()
export class ImageGenerationService {
  constructor(
    private readonly connections: AiConnectionService,
    private readonly assets: AssetService,
    private readonly client: ImageGenerationClient,
  ) {}

  async generate(
    userId: number,
    prompt: string,
    orientation: ImageOrientation = 'landscape',
  ): Promise<AssetView> {
    let normalized: string;
    try {
      normalized = assertImagePrompt(prompt);
    } catch (error) {
      if (error instanceof ImageGenerationRuleViolationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
    const credentials = await this.connections.credentialsForImages(userId);
    if (!credentials) {
      throw new ServiceUnavailableException(
        'Para generar imágenes en el estudio conecta una llave de API de Grok, OpenAI o Gemini. Un plan de ChatGPT, SuperGrok o Antigravity cubre el rol de imágenes, pero las stills del estudio salen por la API.',
      );
    }
    try {
      const bytes = await this.client.generate(credentials, normalized, orientation);
      return await this.assets.store(userId, bytes, imageNameFromPrompt(normalized), {
        origin: 'ai_image',
        prompt: normalized,
      });
    } catch (error) {
      if (error instanceof ImageGenerationRequestError || error instanceof ImageGenerationRuleViolationError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }
}
