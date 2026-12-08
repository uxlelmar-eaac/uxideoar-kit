import { httpClient } from '@/common/api/HttpClient';

/** Provider as the backend declares it: the panel never invents a provider. */
export type AiAuthKind = 'api_key' | 'oauth' | 'local' | 'subscription';
export type AiConnectionStatus = 'UNVERIFIED' | 'OK' | 'INVALID' | 'PENDING_PROJECT';

/** Same list the backend validates. `global` routes to the nearest region. */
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
export type AiScriptSelection = 'chosen' | 'automatic';
export type AiImageSelection = 'automatic';

export interface AiProvider {
  id: string;
  name: string;
  description: string;
  authKind: AiAuthKind;
  /** What the key does; absent means it writes text. Search and audio keys never draft scripts. */
  capability?: 'text' | 'audio' | 'search';
  baseUrl: string | null;
  verifyPath: string | null;
  keyPrefix: string | null;
  docsUrl: string;
  defaultModel: string | null;
  connected: boolean;
  status: AiConnectionStatus | null;
  model: string | null;
  keyHint: string | null;
  lastError: string | null;
  scriptSelection: AiScriptSelection | null;
  scriptSlotSaved: boolean;
  imageSelection: AiImageSelection | null;
  setupSteps?: string[];
  signInBrand?: string;
  oauthAccount: string | null;
  oauthReady: boolean;
}

export interface AiConnectInput {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  projectId?: string;
  location?: string;
}

export interface AiCloudProject {
  projectId: string;
  name: string;
}

export interface AiVerifyResult {
  status: 'OK' | 'INVALID' | 'UNSUPPORTED';
  message: string;
}

export const listAiProviders = (): Promise<AiProvider[]> => httpClient.get<AiProvider[]>('/ai/providers');

export const connectAiProvider = (providerId: string, input: AiConnectInput): Promise<AiProvider> =>
  httpClient.put<AiProvider>(`/ai/providers/${providerId}`, input);

export const verifyAiProvider = (providerId: string): Promise<AiVerifyResult> =>
  httpClient.post<AiVerifyResult>(`/ai/providers/${providerId}/verify`);

/** Marks a saved connection as the one the studio uses for scripts. */
export const assignAiScriptSlot = (providerId: string): Promise<AiProvider> =>
  httpClient.post<AiProvider>(`/ai/providers/${providerId}/script-slot`, {});

/** URL of the provider's official sign-in. The browser leaves the app to it. */
export const startAiOAuth = (providerId: string): Promise<{ authorizeUrl: string }> =>
  httpClient.post<{ authorizeUrl: string }>(`/ai/providers/${providerId}/oauth/start`, {});

export const listAiOAuthProjects = (providerId: string): Promise<AiCloudProject[]> =>
  httpClient.get<AiCloudProject[]>(`/ai/providers/${providerId}/oauth/projects`);

/** The official agent behind a subscription, and the account signed into it. */
export interface AiSubscription {
  installed: boolean;
  installing: boolean;
  installError: string | null;
  size: string | null;
  account: {
    connected: boolean;
    who: string | null;
    plan: string | null;
    connecting: {
      url: string | null;
      userCode: string | null;
      needsCode: boolean;
      codeSent: boolean;
      starting: boolean;
    } | null;
    error: string | null;
  };
  limits: Array<{ name: string; used: number; resetsAt: string | null }> | null;
}

export type AiSubscriptionAction = 'login' | 'code' | 'cancel' | 'logout';

export const getAiSubscription = (providerId: string): Promise<AiSubscription> =>
  httpClient.get<AiSubscription>(`/ai/providers/${providerId}/subscription`);

export const runAiSubscriptionAction = (
  providerId: string,
  action: AiSubscriptionAction,
  code?: string,
): Promise<AiSubscription> =>
  httpClient.post<AiSubscription>(`/ai/providers/${providerId}/subscription/${action}`, code ? { code } : {});

export const disconnectAiProvider = (providerId: string): Promise<void> =>
  httpClient.delete<void>(`/ai/providers/${providerId}`);

export interface AiOverviewRow {
  userId: number;
  email: string;
  providerId: string;
  status: AiConnectionStatus;
  model: string;
}

export interface AiOverview {
  connections: AiOverviewRow[];
}

/** Solo root: quién conectó qué, sin ninguna llave. */
export const getAiOverview = (): Promise<AiOverview> => httpClient.get<AiOverview>('/ai/overview');
