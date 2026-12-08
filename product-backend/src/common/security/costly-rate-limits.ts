import type { RateLimiterOptions } from 'nestjs-rate-limiter';

/**
 * Per-client windows for the endpoints that spend money or CPU (AI calls,
 * renders, uploads). The global default (RATE_LIMIT_PER_MINUTE, 600) is meant for cheap
 * reads; these stop a loop in a browser tab from draining a provider key or
 * filling the render queue. Each group has its own bucket.
 */
const TEN_MINUTES = 600;

const window = (keyPrefix: string, points: number): RateLimiterOptions => ({
  keyPrefix,
  points,
  duration: TEN_MINUTES,
  errorMessage:
    'Demasiadas solicitudes seguidas. Espera unos minutos e inténtalo de nuevo.',
});

export const SCRIPT_RATE_LIMIT = window('ai-script', 30);
export const IMAGE_RATE_LIMIT = window('ai-image', 120);
export const STUDIO_AI_RATE_LIMIT = window('studio-ai', 60);
export const RENDER_RATE_LIMIT = window('render-create', 20);
export const UPLOAD_RATE_LIMIT = window('asset-upload', 60);
