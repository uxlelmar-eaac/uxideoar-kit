import { Injectable } from '@nestjs/common';
import {
  IMAGE_PROVIDER_IDS,
  type ImageProviderId,
} from '../domain/image-generation';
import { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import { SecretCipher } from '../infrastructure/secret-cipher';

export interface ImageCredentialsOf {
  readonly providerId: ImageProviderId;
  readonly apiKey: string;
  readonly baseUrl: string;
}

/**
 * Every image key the user has connected and not marked broken, so a caller
 * can fall back from one to the next (avatars). The key never leaves the
 * backend; the base URL is the one stored on the connection.
 */
@Injectable()
export class AiImageCredentials {
  constructor(
    private readonly repository: AiConnectionRepository,
    private readonly cipher: SecretCipher,
  ) {}

  async all(userId: number): Promise<ImageCredentialsOf[]> {
    const rows = await this.repository.listForUser(userId);
    return IMAGE_PROVIDER_IDS.flatMap(providerId => {
      const row = rows.find(
        candidate =>
          candidate.providerId === providerId &&
          candidate.secretCipher !== null &&
          candidate.status !== 'INVALID',
      );
      return row?.secretCipher
        ? [
            {
              providerId,
              apiKey: this.cipher.decrypt(row.secretCipher),
              baseUrl: row.baseUrl,
            },
          ]
        : [];
    });
  }
}
