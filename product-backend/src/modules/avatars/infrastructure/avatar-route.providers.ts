import type {
  AvatarImageRequest,
  AvatarImageResult,
  AvatarImageRoute,
} from '../domain/avatar-image-route';
import { AvatarRouteError } from '../domain/avatar-image-route';
import {
  dataUrl,
  firstImageOf,
  mimeOf,
  postProviderJson,
  type ProviderCredentials,
} from './avatar-route.http';

/**
 * Paid routes with reference images (AV-1.2), on the user's own keys.
 * Models and prices checked on 2026-11-19: Gemini image output has no free
 * tier, `gpt-image-1` was shut down on 2026-10-23 (GPT-Image-2.6 Flare
 * replaces it), Grok Imagine 2.0 edits take up to 5 references as JSON.
 */
export const GEMINI_AVATAR_MODEL =
  process.env.AVATAR_GEMINI_IMAGE_MODEL ?? 'gemini-3.1-flash-image';
export const GROK_AVATAR_MODEL =
  process.env.AVATAR_GROK_IMAGE_MODEL ?? 'grok-imagine-image-2.0';
export const OPENAI_AVATAR_MODEL =
  process.env.AVATAR_OPENAI_IMAGE_MODEL ?? 'gpt-image-2.6-flare';

/** USD per 1K image: Gemini $0.067; Grok and OpenAI are estimates refined by usage when reported. */
export const ROUTE_COST_USD = {
  gemini: 0.067,
  grok: 0.04,
  openai: 0.06,
} as const;
const OPENAI_IMAGE_OUTPUT_PER_TOKEN = 30 / 1_000_000;
const OPENAI_IMAGE_INPUT_PER_TOKEN = 8 / 1_000_000;
const OPENAI_TEXT_INPUT_PER_TOKEN = 5 / 1_000_000;
const GEMINI_INPUT_PER_TOKEN = 0.5 / 1_000_000;
const MAX_REFERENCES = { gemini: 4, grok: 5, openai: 8 } as const;

/** The native Gemini API root from the OpenAI-compatible base stored on the connection. */
export const geminiNativeBase = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '').replace(/\/openai$/, '');

export class GeminiAvatarRoute implements AvatarImageRoute {
  readonly id = 'gemini' as const;
  readonly acceptsReferences = true;
  readonly supportsSeed = true;
  readonly estimatedCostUsd = ROUTE_COST_USD.gemini;
  constructor(
    private readonly credentials: ProviderCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generate(request: AvatarImageRequest): Promise<AvatarImageResult> {
    const references = request.references.slice(0, MAX_REFERENCES.gemini);
    const body = await postProviderJson(
      this.fetchImpl,
      this.id,
      `${geminiNativeBase(this.credentials.baseUrl)}/models/${GEMINI_AVATAR_MODEL}:generateContent`,
      { 'x-goog-api-key': this.credentials.apiKey },
      {
        contents: [
          {
            parts: [
              ...references.map(bytes => ({
                inlineData: {
                  mimeType: mimeOf(bytes),
                  data: bytes.toString('base64'),
                },
              })),
              { text: request.prompt },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '1:1' },
          ...(request.seed !== null ? { seed: request.seed } : {}),
        },
      },
    );
    const candidate = (
      body.candidates as Array<Record<string, unknown>> | undefined
    )?.[0];
    const parts =
      (
        candidate?.content as
          | { parts?: Array<{ inlineData?: { data?: string } }> }
          | undefined
      )?.parts ?? [];
    const image = parts.find(part => part.inlineData?.data)?.inlineData?.data;
    if (!image) {
      const blocked =
        candidate?.finishReason ??
        (body.promptFeedback as { blockReason?: string } | undefined)
          ?.blockReason;
      throw new AvatarRouteError(
        this.id,
        blocked ? 'moderation' : 'invalid',
        `Gemini no devolvió imagen (${typeof blocked === 'string' ? blocked : 'sin motivo'}).`,
      );
    }
    const promptTokens = Number(
      (body.usageMetadata as { promptTokenCount?: number } | undefined)
        ?.promptTokenCount ?? 0,
    );
    return {
      bytes: Buffer.from(image, 'base64'),
      routeId: this.id,
      costUsd: ROUTE_COST_USD.gemini + promptTokens * GEMINI_INPUT_PER_TOKEN,
      seed: request.seed,
    };
  }
}

export class GrokAvatarRoute implements AvatarImageRoute {
  readonly id = 'grok' as const;
  readonly acceptsReferences = true;
  readonly supportsSeed = false;
  readonly estimatedCostUsd = ROUTE_COST_USD.grok;
  constructor(
    private readonly credentials: ProviderCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generate(request: AvatarImageRequest): Promise<AvatarImageResult> {
    const base = this.credentials.baseUrl.replace(/\/+$/, '');
    const headers = { Authorization: `Bearer ${this.credentials.apiKey}` };
    const references = request.references
      .slice(0, MAX_REFERENCES.grok)
      .map(bytes => ({ type: 'image_url', url: dataUrl(bytes) }));
    const common = {
      model: GROK_AVATAR_MODEL,
      prompt: request.prompt,
      response_format: 'b64_json',
      aspect_ratio: '1:1',
    };
    const body =
      references.length === 0
        ? await postProviderJson(
            this.fetchImpl,
            this.id,
            `${base}/images/generations`,
            headers,
            { ...common, n: 1 },
          )
        : await postProviderJson(
            this.fetchImpl,
            this.id,
            `${base}/images/edits`,
            headers,
            {
              ...common,
              ...(references.length === 1
                ? { image: references[0] }
                : { images: references }),
            },
          );
    const reported = Number(
      (body.usage as { cost_usd?: number } | undefined)?.cost_usd ?? NaN,
    );
    return {
      bytes: await firstImageOf(this.fetchImpl, this.id, body),
      routeId: this.id,
      costUsd: Number.isFinite(reported) ? reported : ROUTE_COST_USD.grok,
      seed: null,
    };
  }
}

export class OpenAiAvatarRoute implements AvatarImageRoute {
  readonly id = 'openai' as const;
  readonly acceptsReferences = true;
  readonly supportsSeed = false;
  readonly estimatedCostUsd = ROUTE_COST_USD.openai;
  constructor(
    private readonly credentials: ProviderCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async generate(request: AvatarImageRequest): Promise<AvatarImageResult> {
    const base = this.credentials.baseUrl.replace(/\/+$/, '');
    const headers = { Authorization: `Bearer ${this.credentials.apiKey}` };
    // The API can cut the background itself; the matte still checks and cleans it.
    const common = {
      model: OPENAI_AVATAR_MODEL,
      prompt: request.prompt,
      size: '1024x1024',
      quality: 'medium',
      background: 'transparent',
      output_format: 'png',
    };
    const references = request.references
      .slice(0, MAX_REFERENCES.openai)
      .map(bytes => ({ image_url: dataUrl(bytes) }));
    const body =
      references.length === 0
        ? await postProviderJson(
            this.fetchImpl,
            this.id,
            `${base}/images/generations`,
            headers,
            { ...common, n: 1 },
          )
        : await postProviderJson(
            this.fetchImpl,
            this.id,
            `${base}/images/edits`,
            headers,
            { ...common, images: references },
          );
    return {
      bytes: await firstImageOf(this.fetchImpl, this.id, body),
      routeId: this.id,
      costUsd: openAiCost(body.usage) ?? ROUTE_COST_USD.openai,
      seed: null,
    };
  }
}

/** Real cost from the `usage` block of a GPT Image response, when present. */
export const openAiCost = (usage: unknown): number | null => {
  const parsed = usage as
    | {
        output_tokens?: number;
        input_tokens_details?: { image_tokens?: number; text_tokens?: number };
      }
    | undefined;
  if (!parsed?.output_tokens) return null;
  const details = parsed.input_tokens_details ?? {};
  return (
    parsed.output_tokens * OPENAI_IMAGE_OUTPUT_PER_TOKEN +
    (details.image_tokens ?? 0) * OPENAI_IMAGE_INPUT_PER_TOKEN +
    (details.text_tokens ?? 0) * OPENAI_TEXT_INPUT_PER_TOKEN
  );
};
