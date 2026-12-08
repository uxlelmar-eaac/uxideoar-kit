/**
 * Catalog of AI providers the platform can connect, per user.
 *
 * Each entry declares how it authenticates and where it speaks. The list is
 * server-side on purpose: a client never invents a provider or an endpoint.
 */

export type AiAuthKind = 'api_key' | 'oauth' | 'local' | 'subscription';

/** What a connection is for. Only `text` providers ever draft scripts. */
export type AiCapability = 'text' | 'audio' | 'search';

export interface AiProvider {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly authKind: AiAuthKind;
  /** Base URL of an OpenAI-compatible API, when the provider has one. */
  readonly baseUrl: string | null;
  /** Endpoint used to prove a key works, relative to `baseUrl`. */
  readonly verifyPath: string | null;
  /** Short prefix that helps the user recognize their own key. */
  readonly keyPrefix: string | null;
  readonly docsUrl: string;
  readonly defaultModel: string | null;
  /** Header that carries the key on verify. `Authorization` sends it as Bearer. */
  readonly keyHeader?: string;
  /** Fixed headers the verify call needs besides the key. */
  readonly verifyHeaders?: Readonly<Record<string, string>>;
  /** Short official steps to get the credential, shown on the card. */
  readonly setupSteps?: readonly string[];
  /** Subscriptions: the account the sign-in button names. */
  readonly signInBrand?: string;
  /** Defaults to `text`. Voice and music (`audio`) or web search (`search`) never draft scripts. */
  readonly capability?: AiCapability;
}

export const capabilityOf = (
  provider: Pick<AiProvider, 'capability'>,
): AiCapability => provider.capability ?? 'text';

/** Web search provider used by the research workshop with the user's own key. */
export const TAVILY_PROVIDER_ID = 'tavily';

/** Marker in `secretCipher` for subscription rows: the session lives with the agent, not here. */
export const SUBSCRIPTION_SECRET_MARKER = 'subscription';

/** OAuth provider whose base URL is filled with the user's own project. */
export const GOOGLE_PROVIDER_ID = 'google';

/** Vertex AI regions that serve Gemini through the OpenAI-compatible endpoint. */
export const VERTEX_LOCATIONS = [
  'global',
  'us-central1',
  'us-east4',
  'us-east5',
  'us-west1',
  'northamerica-northeast1',
  'southamerica-east1',
  'europe-west1',
  'europe-west4',
  'asia-northeast1',
] as const;

/** OpenAI-compatible Vertex endpoint for one project and region. */
export function vertexBaseUrl(projectId: string, location: string): string {
  const host = location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${projectId}/locations/${location}/endpoints/openapi`;
}

export const AI_PROVIDERS: readonly AiProvider[] = [
  {
    id: 'grok',
    name: 'Grok (xAI)',
    description: 'Claves de xAI para redactar y razonar.',
    authKind: 'api_key',
    baseUrl: 'https://api.x.ai/v1',
    verifyPath: '/models',
    keyPrefix: 'xai-',
    docsUrl: 'https://console.x.ai/team/default/api-keys',
    defaultModel: 'grok-4',
    setupSteps: [
      'Entra a la consola de xAI con tu cuenta de X o tu correo.',
      'Crea una llave en API Keys y cópiala.',
      'Pégala aquí: la verificamos al momento.',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'Modelos de OpenAI para guiones e imágenes.',
    authKind: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
    verifyPath: '/models',
    keyPrefix: 'sk-',
    docsUrl: 'https://platform.openai.com/api-keys',
    defaultModel: 'gpt-4o-mini',
    setupSteps: [
      'Inicia sesión en la plataforma de OpenAI (la suscripción de ChatGPT no incluye la API).',
      'Crea una llave secreta y agrega saldo en Billing.',
      'Pégala aquí: la verificamos al momento.',
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    description: 'Modelos Claude para redacción larga.',
    authKind: 'api_key',
    baseUrl: 'https://api.anthropic.com/v1',
    verifyPath: '/models',
    keyPrefix: 'sk-ant-',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-4-5',
    keyHeader: 'x-api-key',
    verifyHeaders: { 'anthropic-version': '2023-06-01' },
    setupSteps: [
      'Inicia sesión en la consola de Anthropic (Claude Pro o Max no incluyen la API).',
      'Crea una llave en API Keys y agrega créditos en Billing.',
      'Pégala aquí: la verificamos al momento.',
    ],
  },
  {
    id: GOOGLE_PROVIDER_ID,
    name: 'Google (Gemini en Vertex AI)',
    description: 'Inicia sesión con Google y usa Gemini con tu proyecto de Google Cloud.',
    authKind: 'oauth',
    // The connection stores the URL with the user's own project and region.
    baseUrl: null,
    verifyPath: null,
    keyPrefix: null,
    docsUrl: 'https://console.cloud.google.com/vertex-ai',
    defaultModel: 'google/gemini-2.5-flash',
    setupSteps: [
      'Inicia sesión con tu cuenta de Google.',
      'Elige un proyecto con facturación y la API de Vertex AI habilitada.',
      'El consumo se cobra a ese proyecto, no a Uxideoar.',
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'Claves de AI Studio.',
    authKind: 'api_key',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    verifyPath: '/models',
    keyPrefix: 'AIza',
    docsUrl: 'https://aistudio.google.com/apikey',
    defaultModel: 'gemini-2.0-flash',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'API compatible con OpenAI, más barata para borradores.',
    authKind: 'api_key',
    baseUrl: 'https://api.deepseek.com/v1',
    verifyPath: '/models',
    keyPrefix: 'sk-',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    defaultModel: 'deepseek-chat',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    description: 'Una llave para muchos modelos.',
    authKind: 'api_key',
    baseUrl: 'https://openrouter.ai/api/v1',
    verifyPath: '/models',
    keyPrefix: 'sk-or-',
    docsUrl: 'https://openrouter.ai/keys',
    defaultModel: 'openai/gpt-4o-mini',
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    description: 'Voces, clonación de voz y música para tus videos.',
    authKind: 'api_key',
    baseUrl: 'https://api.elevenlabs.io',
    verifyPath: '/v1/user',
    keyPrefix: 'sk_',
    docsUrl: 'https://elevenlabs.io/app/settings/api-keys',
    defaultModel: 'eleven_multilingual_v2',
    keyHeader: 'xi-api-key',
    capability: 'audio',
    setupSteps: [
      'Inicia sesión en ElevenLabs y abre API Keys en la configuración.',
      'Crea una llave con acceso a voces, texto a voz y música.',
      'Pégala aquí: la verificamos al momento.',
    ],
  },
  {
    id: TAVILY_PROVIDER_ID,
    name: 'Tavily',
    description: 'Búsqueda web para el taller de Investigación, con el contenido limpio de cada página.',
    authKind: 'api_key',
    baseUrl: 'https://api.tavily.com',
    verifyPath: '/usage',
    keyPrefix: 'tvly-',
    docsUrl: 'https://app.tavily.com/home',
    defaultModel: null,
    capability: 'search',
    setupSteps: [
      'Crea una cuenta en Tavily (el plan gratis incluye búsquedas cada mes).',
      'Copia tu llave en API Keys.',
      'Pégala aquí: la verificamos al momento.',
    ],
  },
  {
    id: 'local',
    name: 'Modelo local',
    description: 'Ollama o llama.cpp en tu red, sin llave.',
    authKind: 'local',
    baseUrl: 'http://127.0.0.1:11434/v1',
    verifyPath: '/models',
    keyPrefix: null,
    docsUrl: 'https://ollama.com',
    defaultModel: 'llama3.1',
  },
  subscriptionProvider({
    id: 'claude-subscription',
    name: 'Claude',
    description: 'Tu plan Claude Pro o Max, con Claude Code.',
    engine: 'claude-code',
    docsUrl: 'https://claude.ai/settings/usage',
    brand: 'Claude',
  }),
  subscriptionProvider({
    id: 'chatgpt-subscription',
    name: 'ChatGPT',
    description: 'Tu plan ChatGPT Plus o Pro: guiones e imágenes, con Codex.',
    engine: 'codex',
    docsUrl: 'https://chatgpt.com/codex/settings/usage',
    brand: 'ChatGPT',
  }),
  subscriptionProvider({
    id: 'grok-subscription',
    name: 'SuperGrok',
    description: 'Tu plan SuperGrok o X Premium+: guiones e imágenes, con Grok Build.',
    engine: 'grok-build',
    docsUrl: 'https://grok.com',
    brand: 'Grok',
  }),
  subscriptionProvider({
    id: 'antigravity-subscription',
    name: 'Antigravity',
    description: 'Tu plan Google AI Pro o Ultra: guiones e imágenes, con Antigravity.',
    engine: 'antigravity',
    docsUrl: 'https://antigravity.google',
    brand: 'Google',
  }),
];

/**
 * A subscription used through the vendor's official agent, which Uxideoar
 * downloads and runs for each user. The vendor session stays in that user's
 * agent folder; Uxideoar never reads it.
 */
function subscriptionProvider(spec: {
  id: string;
  name: string;
  description: string;
  engine: string;
  docsUrl: string;
  /** Whose sign-in the button opens. */
  brand: string;
}): AiProvider {
  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    authKind: 'subscription',
    baseUrl: null,
    verifyPath: `/models/${spec.engine}`,
    keyPrefix: null,
    docsUrl: spec.docsUrl,
    defaultModel: spec.engine,
    signInBrand: spec.brand,
  };
}

export function findAiProvider(id: string): AiProvider | null {
  return AI_PROVIDERS.find((provider) => provider.id === id) ?? null;
}

/**
 * Every subscription agent is offered by default (ADR-002). `AI_SUBSCRIPTION_AGENTS`
 * narrows it with a comma list of provider ids, `all` or `none`; ADR-001 records
 * which vendor terms forbid a hosted agent.
 */
export function enabledSubscriptionIds(
  raw: string | undefined = process.env.AI_SUBSCRIPTION_AGENTS,
): ReadonlySet<string> {
  const value = raw?.trim().toLowerCase();
  const subscriptions = AI_PROVIDERS.filter((provider) => provider.authKind === 'subscription');
  if (!value || value === 'all') return new Set(subscriptions.map((provider) => provider.id));
  if (value === 'none') return new Set();
  const asked = new Set(value.split(',').map((id) => id.trim()).filter(Boolean));
  return new Set(subscriptions.map((provider) => provider.id).filter((id) => asked.has(id)));
}

/** Every API key or OAuth provider is offered; a subscription only when enabled. */
export function isProviderOffered(
  provider: Pick<AiProvider, 'id' | 'authKind'>,
  enabled: ReadonlySet<string> = enabledSubscriptionIds(),
): boolean {
  return provider.authKind !== 'subscription' || enabled.has(provider.id);
}
