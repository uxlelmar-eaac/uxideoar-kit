import { Injectable } from '@nestjs/common';
import { AiConnectionService } from '../../ai/application/ai-connection.service';

const VISION_TIMEOUT_MS = 60_000;

/**
 * One-sentence description of an image, with the user's script connection
 * (OpenAI-compatible chat with an image part). Null when the model cannot
 * see images or nothing is connected; the image still goes as a reference.
 */
@Injectable()
export class AvatarVisionClient {
  constructor(private readonly connections: AiConnectionService) {}

  async describe(
    userId: number,
    image: Buffer,
    mimeType: string,
    instruction: string,
  ): Promise<string | null> {
    const credentials = await this.connections
      .credentialsForScripts(userId)
      .catch(() => null);
    if (!credentials) return null;
    try {
      const response = await fetch(
        `${credentials.baseUrl.replace(/\/+$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${credentials.apiKey}`,
          },
          body: JSON.stringify({
            model: credentials.model,
            max_tokens: 120,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: instruction },
                  {
                    type: 'image_url',
                    image_url: {
                      url: `data:${mimeType};base64,${image.toString('base64')}`,
                    },
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        },
      );
      if (!response.ok) return null;
      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      const content = body.choices?.[0]?.message?.content;
      return typeof content === 'string' && content.trim() ? content : null;
    } catch {
      return null;
    }
  }
}
