/**
 * Rules for connecting AI providers and for choosing which connection drafts
 * scripts or makes images. The catalog itself lives in `ai-provider.catalog`.
 */

import {
  IMAGE_PROVIDER_IDS,
  IMAGE_SUBSCRIPTION_IDS,
  isImageCapableProviderId,
} from './image-generation';
import {
  VERTEX_LOCATIONS,
  capabilityOf,
  findAiProvider,
  vertexBaseUrl,
  type AiProvider,
} from './ai-provider.catalog';

export * from './ai-provider.catalog';

/** Google Cloud project ids: 6-30 chars, lowercase, digits and hyphens. */
const PROJECT_ID_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

/** What the client may send when connecting a provider. */
export interface AiConnectInput {
  readonly apiKey?: string;
  readonly baseUrl?: string;
  readonly model?: string;
  /** OAuth only: the user's Google Cloud project. */
  readonly projectId?: string;
  /** OAuth only: a region from `VERTEX_LOCATIONS`. */
  readonly location?: string;
}

export const MIN_KEY_LENGTH = 8;
export const MAX_KEY_LENGTH = 512;
export const MAX_BASE_URL_LENGTH = 300;

export class AiConnectionRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AiConnectionRuleViolationError';
  }
}

/** Only http(s) and never a scheme with credentials: this URL is fetched server-side. */
export function assertBaseUrl(raw: string): string {
  const value = raw.trim().replace(/\/+$/, '');
  if (value.length === 0 || value.length > MAX_BASE_URL_LENGTH) {
    throw new AiConnectionRuleViolationError('base_url_invalid', 'La dirección del proveedor no es válida.');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new AiConnectionRuleViolationError('base_url_invalid', 'La dirección del proveedor no es válida.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AiConnectionRuleViolationError('base_url_invalid', 'Solo se admiten direcciones http o https.');
  }
  if (parsed.username || parsed.password) {
    throw new AiConnectionRuleViolationError('base_url_invalid', 'La dirección no debe llevar credenciales.');
  }
  return value;
}

/** Validates what the user wants to connect and returns it normalized. */
export function assertAiConnectInput(
  provider: AiProvider,
  input: AiConnectInput,
): { apiKey: string | null; baseUrl: string; model: string } {
  const rawKey = (input.apiKey ?? '').trim();
  if (provider.authKind === 'subscription') {
    throw new AiConnectionRuleViolationError(
      'subscription_sign_in',
      'Esta suscripción se conecta iniciando sesión con tu cuenta.',
    );
  }
  if (provider.authKind === 'api_key') {
    if (rawKey.length < MIN_KEY_LENGTH) {
      throw new AiConnectionRuleViolationError('key_too_short', 'La llave parece incompleta.');
    }
    if (rawKey.length > MAX_KEY_LENGTH) {
      throw new AiConnectionRuleViolationError('key_too_long', 'La llave es demasiado larga.');
    }
    if (/\s/.test(rawKey)) {
      throw new AiConnectionRuleViolationError('key_with_spaces', 'La llave no debe llevar espacios.');
    }
  }
  if (provider.authKind === 'oauth') {
    if (rawKey.length > 0) {
      throw new AiConnectionRuleViolationError(
        'oauth_rejects_key',
        'Este proveedor se conecta iniciando sesión, no con una llave.',
      );
    }
    const projectId = (input.projectId ?? '').trim();
    const location = (input.location ?? 'global').trim();
    if (!PROJECT_ID_PATTERN.test(projectId)) {
      throw new AiConnectionRuleViolationError('project_invalid', 'Elige un proyecto de Google Cloud válido.');
    }
    if (!(VERTEX_LOCATIONS as readonly string[]).includes(location)) {
      throw new AiConnectionRuleViolationError('location_invalid', 'La región elegida no está disponible.');
    }
    return {
      apiKey: null,
      baseUrl: vertexBaseUrl(projectId, location),
      model: (input.model ?? provider.defaultModel ?? '').trim(),
    };
  }
  const baseUrl = assertBaseUrl(input.baseUrl ?? provider.baseUrl ?? '');
  return {
    apiKey: rawKey.length > 0 ? rawKey : null,
    baseUrl,
    model: (input.model ?? provider.defaultModel ?? '').trim(),
  };
}

/** Row the studio can see. The cipher stays closed until the service decrypts it. */
export interface StoredAiConnection {
  readonly providerId: string;
  readonly secretCipher: string | null;
  readonly baseUrl: string;
  readonly model: string;
  readonly status: string;
  readonly scriptSlot: boolean;
}

export type ScriptConnectionChoice =
  | {
      readonly kind: 'key';
      readonly providerId: string;
      /** `null` for a local server, which takes no key. */
      readonly secretCipher: string | null;
      readonly baseUrl: string;
      readonly model: string;
    }
  | { readonly kind: 'none' };

/** Signed in with OAuth but no project chosen yet: it cannot draft. */
export const PENDING_PROJECT_STATUS = 'PENDING_PROJECT';

const connectionIsUsable = (row: StoredAiConnection): boolean =>
  row.status !== 'INVALID' && row.status !== PENDING_PROJECT_STATUS;

/** A key to send, or a local server (Ollama, LM Studio) that needs none. */
const canDraft = (row: StoredAiConnection): boolean =>
  connectionIsUsable(row) &&
  capabilityOf(findAiProvider(row.providerId) ?? {}) === 'text' &&
  (row.secretCipher !== null || findAiProvider(row.providerId)?.authKind === 'local');

/**
 * The saved slot wins when it can actually draft. A broken slot falls through
 * to the first usable key, which is the behavior for accounts that never
 * picked one. The platform has no engine of its own.
 */
export function chooseScriptConnection(
  rows: readonly StoredAiConnection[],
): ScriptConnectionChoice {
  const chosen = rows.find((row) => row.scriptSlot && canDraft(row));
  if (chosen) {
    return {
      kind: 'key',
      providerId: chosen.providerId,
      secretCipher: chosen.secretCipher,
      baseUrl: chosen.baseUrl,
      model: chosen.model,
    };
  }
  const fallback = rows.find(canDraft);
  if (!fallback) {
    return { kind: 'none' };
  }
  return {
    kind: 'key',
    providerId: fallback.providerId,
    secretCipher: fallback.secretCipher,
    baseUrl: fallback.baseUrl,
    model: fallback.model,
  };
}

/**
 * Who covers the studio image role: API keys first (Grok → OpenAI → Gemini),
 * then an image-capable subscription (ChatGPT / SuperGrok / Antigravity).
 * Text-only providers (and Claude's subscription) are ignored.
 */
export function chooseImageProviderId(rows: readonly StoredAiConnection[]): string | null {
  const order = [...IMAGE_PROVIDER_IDS, ...IMAGE_SUBSCRIPTION_IDS];
  for (const providerId of order) {
    if (!isImageCapableProviderId(providerId)) continue;
    const row = rows.find(
      (candidate) =>
        candidate.providerId === providerId &&
        candidate.secretCipher !== null &&
        connectionIsUsable(candidate),
    );
    if (row) {
      return providerId;
    }
  }
  return null;
}

/** Last four characters only: enough to recognize a key, useless to steal it. */
export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 4) {
    return '••••';
  }
  return `${'•'.repeat(4)}${trimmed.slice(-4)}`;
}
