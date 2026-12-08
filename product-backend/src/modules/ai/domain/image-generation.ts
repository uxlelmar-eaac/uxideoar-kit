/**
 * Turns a short prompt into one still, using the user's own key.
 * Google Flow is not a provider here.
 */

export const IMAGE_PROVIDER_IDS = ['grok', 'openai', 'gemini'] as const;

export type ImageProviderId = (typeof IMAGE_PROVIDER_IDS)[number];

/**
 * Subscriptions whose plan includes image generation (ChatGPT, SuperGrok,
 * Antigravity / Google AI). They satisfy the studio image role; stills from
 * the API still prefer a key in IMAGE_PROVIDER_IDS when one is connected.
 * Claude's subscription stays text-only.
 */
export const IMAGE_SUBSCRIPTION_IDS = [
  'chatgpt-subscription',
  'grok-subscription',
  'antigravity-subscription',
] as const;

export type ImageSubscriptionId = (typeof IMAGE_SUBSCRIPTION_IDS)[number];

/** API key or image-capable subscription. */
export const isImageCapableProviderId = (providerId: string): boolean =>
  (IMAGE_PROVIDER_IDS as readonly string[]).includes(providerId) ||
  (IMAGE_SUBSCRIPTION_IDS as readonly string[]).includes(providerId);

/** Frame shape of the video the still is for. */
export type ImageOrientation = 'landscape' | 'portrait' | 'square';

export const MIN_IMAGE_PROMPT = 3;
export const MAX_IMAGE_PROMPT = 1000;

export class ImageGenerationRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ImageGenerationRuleViolationError';
  }
}

/** The still model for a provider. The text model on the connection is not used. */
export const imageModelFor = (providerId: string): string => {
  if (providerId === 'openai') return 'dall-e-3';
  if (providerId === 'gemini') return 'imagen-4.0-generate-001';
  return 'grok-imagine-image-2.0';
};

const GROK_ASPECT: Record<ImageOrientation, string> = {
  landscape: '16:9',
  portrait: '9:16',
  square: '1:1',
};

const OPENAI_SIZE: Record<ImageOrientation, string> = {
  landscape: '1792x1024',
  portrait: '1024x1792',
  square: '1024x1024',
};

/**
 * Size fields each API accepts. Gemini's OpenAI-compatible images endpoint
 * takes no size, so it gets none and the still is cropped at render time.
 */
export const imageSizeParams = (
  providerId: string,
  orientation: ImageOrientation,
): Record<string, string> => {
  if (providerId === 'grok') {
    return { aspect_ratio: GROK_ASPECT[orientation], resolution: '1k' };
  }
  if (providerId === 'openai') {
    return { size: OPENAI_SIZE[orientation] };
  }
  return {};
};

export const assertImagePrompt = (prompt: string): string => {
  const trimmed = prompt.trim();
  if (trimmed.length < MIN_IMAGE_PROMPT || trimmed.length > MAX_IMAGE_PROMPT) {
    throw new ImageGenerationRuleViolationError(
      'image_prompt',
      'El texto de la imagen debe tener entre 3 y 1000 caracteres.',
    );
  }
  return trimmed;
};

export const imageNameFromPrompt = (prompt: string): string => {
  const words = prompt
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, 40);
  return `${words.length > 0 ? words : 'generada'}.png`;
};

interface ImageApiBody {
  data?: Array<{ b64_json?: string; url?: string }>;
  error?: { message?: string };
}

/** Reads the first still. A URL is returned only when it is https. */
export const parseImageGeneration = (
  body: unknown,
): { b64: string } | { url: string } => {
  const parsed = body as ImageApiBody;
  if (parsed?.error?.message) {
    throw new ImageGenerationRuleViolationError('image_provider', parsed.error.message);
  }
  const first = parsed?.data?.[0];
  if (first?.b64_json) {
    return { b64: first.b64_json };
  }
  if (first?.url?.startsWith('https://')) {
    return { url: first.url };
  }
  throw new ImageGenerationRuleViolationError(
    'image_provider',
    'El proveedor no devolvió una imagen.',
  );
};
