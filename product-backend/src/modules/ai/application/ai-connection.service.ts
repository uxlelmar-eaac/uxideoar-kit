import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AI_PROVIDERS,
  AiConnectionRuleViolationError,
  assertAiConnectInput,
  chooseImageProviderId,
  chooseScriptConnection,
  enabledSubscriptionIds,
  findAiProvider,
  isProviderOffered,
  TAVILY_PROVIDER_ID,
  type AiConnectInput,
} from '../domain/ai-provider';
import { IMAGE_PROVIDER_IDS, type ImageProviderId } from '../domain/image-generation';
import { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import {
  SubscriptionAgents,
  type SubscriptionAction,
  type SubscriptionEngineView,
} from '../infrastructure/subscription-agents';
import { GoogleOAuthClient, type GoogleProject } from '../infrastructure/google-oauth.client';
import { SecretCipher } from '../infrastructure/secret-cipher';
import {
  toProviderView,
  type AiOAuthOutcome,
  type AiProviderView,
  type AiVerifyResult,
} from './ai-connection.view';
import { AiOAuthFlow } from './ai-oauth.flow';
import { AiSubscriptionFlow, SUBSCRIPTION_TIMEOUT_MS } from './ai-subscription.flow';

export type {
  AiImageSelection,
  AiOAuthOutcome,
  AiProviderView,
  AiScriptSelection,
  AiVerifyResult,
} from './ai-connection.view';

/** One way to reach a text model for this user. */
export interface ScriptCredentials {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly model: string;
  readonly timeoutMs?: number;
  /** An API key used because the subscription in the script slot did not answer. */
  readonly fallbackFromSubscription?: boolean;
}

/** Token to replace `fetch` in tests without touching the network. */
export const AI_FETCH = 'AI_FETCH';

/** Google OAuth client, `null` when the deployment did not configure it. */
export const GOOGLE_OAUTH = 'GOOGLE_OAUTH';

const LOCAL_SERVER_KEY = 'local';

@Injectable()
export class AiConnectionService {
  private readonly fetchImpl: typeof fetch;
  private readonly oauth: AiOAuthFlow;
  private readonly subscriptions: AiSubscriptionFlow;

  constructor(
    private readonly repository: AiConnectionRepository,
    private readonly cipher: SecretCipher,
    @Optional() @Inject(AI_FETCH) fetchImpl?: typeof fetch,
    @Optional() @Inject(GOOGLE_OAUTH) google: GoogleOAuthClient | null = null,
    @Optional() @Inject(SubscriptionAgents) agents: SubscriptionAgents | null = null,
  ) {
    this.fetchImpl = fetchImpl ?? fetch;
    this.oauth = new AiOAuthFlow(repository, cipher, this.fetchImpl, google);
    this.subscriptions = new AiSubscriptionFlow(repository, agents);
  }

  /** Opens a Google sign-in for this user. The browser goes to the returned URL. */
  startOAuth(userId: number, providerId: string): { authorizeUrl: string } {
    return this.oauth.start(userId, providerId);
  }

  /**
   * Finishes the sign-in Google redirected back with. Never throws: the
   * callback is a browser redirect, so every failure becomes a reason code.
   */
  completeOAuth(code: string | undefined, state: string | undefined): Promise<AiOAuthOutcome> {
    return this.oauth.complete(code, state);
  }

  /** Projects the signed-in Google account can bill Gemini to. */
  listOAuthProjects(userId: number, providerId: string): Promise<GoogleProject[]> {
    return this.oauth.listProjects(userId, providerId);
  }

  /** Catalog plus the user's own state, so the panel renders in one request. */
  async providers(userId: number): Promise<AiProviderView[]> {
    const mine = await this.repository.listForUser(userId);
    const choice = chooseScriptConnection(mine);
    const imageProviderId = chooseImageProviderId(mine);
    const enabled = enabledSubscriptionIds();
    return AI_PROVIDERS.filter((provider) => isProviderOffered(provider, enabled)).map((provider) =>
      toProviderView(provider, mine, choice, imageProviderId, this.oauth.isReady),
    );
  }

  /** Connects or replaces a provider for this user. */
  async connect(userId: number, providerId: string, input: AiConnectInput): Promise<AiProviderView> {
    const provider = findAiProvider(providerId);
    if (!provider) {
      throw new NotFoundException(`Proveedor desconocido: ${providerId}`);
    }
    try {
      const normalized = assertAiConnectInput(provider, input);
      if (provider.authKind === 'oauth') {
        const signedIn = await this.repository.findForUser(userId, providerId);
        if (!signedIn?.secretCipher) {
          throw new AiConnectionRuleViolationError(
            'oauth_sign_in_required',
            'Primero inicia sesión con Google.',
          );
        }
        await this.repository.bindOAuthTarget(userId, providerId, normalized);
        return this.viewOf(userId, providerId);
      }
      if (normalized.apiKey && !this.cipher.isConfigured) {
        throw new ServiceUnavailableException(
          'El servidor no tiene AI_SECRET_KEY configurada para guardar llaves.',
        );
      }
      await this.repository.upsert(userId, {
        providerId,
        mode: provider.authKind,
        secretCipher: normalized.apiKey ? this.cipher.encrypt(normalized.apiKey) : null,
        baseUrl: normalized.baseUrl,
        model: normalized.model,
      });
    } catch (error) {
      if (error instanceof AiConnectionRuleViolationError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
          details: { code: error.code },
        });
      }
      throw error;
    }
    return this.viewOf(userId, providerId);
  }

  /** Makes one saved connection the script slot without asking for the key again. */
  async assignScriptSlot(userId: number, providerId: string): Promise<AiProviderView> {
    const provider = findAiProvider(providerId);
    const connection = await this.repository.findForUser(userId, providerId);
    if (!provider || !connection) {
      throw new NotFoundException(`No hay conexión guardada para ${providerId}`);
    }
    if ((provider.capability ?? 'text') !== 'text') {
      throw new BadRequestException({ code: 'not_a_text_provider', message: `${provider.name} no redacta guiones.` });
    }
    await this.repository.focusScriptSlot(userId, providerId);
    return this.viewOf(userId, providerId);
  }

  /** Proves the stored key against the provider, and remembers the outcome. */
  async verify(userId: number, providerId: string): Promise<AiVerifyResult> {
    const provider = findAiProvider(providerId);
    const connection = await this.repository.findForUser(userId, providerId);
    if (!provider || !connection) {
      throw new NotFoundException(`No hay conexión guardada para ${providerId}`);
    }
    if (provider.authKind === 'oauth') {
      return this.oauth.verify(userId, connection);
    }
    if (provider.authKind === 'subscription') {
      return this.subscriptions.verify(userId, provider);
    }
    if (!provider.verifyPath) {
      return { status: 'UNSUPPORTED', message: 'Este proveedor no admite verificación automática.' };
    }

    const key = connection.secretCipher ? this.cipher.decrypt(connection.secretCipher) : null;
    const url = `${connection.baseUrl}${provider.verifyPath}`;
    const keyHeader = provider.keyHeader ?? 'Authorization';
    const headers: Record<string, string> = { ...(provider.verifyHeaders ?? {}) };
    if (key) {
      headers[keyHeader] = keyHeader === 'Authorization' ? `Bearer ${key}` : key;
    }
    try {
      const response = await this.fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      const error = response.ok ? null : `El proveedor respondió ${response.status}.`;
      await this.repository.markVerified(userId, providerId, error);
      return response.ok
        ? { status: 'OK', message: 'La conexión funciona.' }
        : { status: 'INVALID', message: error ?? 'La conexión no funciona.' };
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause);
      await this.repository.markVerified(userId, providerId, error);
      return { status: 'INVALID', message: `No se pudo contactar al proveedor: ${error}` };
    }
  }

  async disconnect(userId: number, providerId: string): Promise<void> {
    const connection = await this.repository.findForUser(userId, providerId);
    if (connection?.mode === 'oauth') {
      await this.oauth.revoke(connection);
    }
    if (connection?.mode === 'subscription') {
      await this.subscriptions.logout(userId, findAiProvider(providerId));
    }
    const removed = await this.repository.delete(userId, providerId);
    if (!removed) {
      throw new NotFoundException(`No hay conexión guardada para ${providerId}`);
    }
  }

  /** This user's first working credentials for drafting, or `null`. */
  async credentialsForScripts(userId: number): Promise<ScriptCredentials | null> {
    return (await this.scriptCredentialChain(userId))[0] ?? null;
  }

  /**
   * Credentials to try in order when drafting: the script slot, and when that
   * slot is a subscription, the first API key behind it, flagged so the studio
   * can say the subscription was skipped. Empty when nothing works.
   */
  /** Local servers ignore the bearer token but OpenAI clients always send one. */
  private openKey(secretCipher: string | null): string {
    return secretCipher ? this.cipher.decrypt(secretCipher) : LOCAL_SERVER_KEY;
  }

  async scriptCredentialChain(userId: number): Promise<ScriptCredentials[]> {
    const rows = await this.repository.listForUser(userId);
    const choice = chooseScriptConnection(rows);
    if (choice.kind !== 'key') {
      return [];
    }
    const row = rows.find((candidate) => candidate.providerId === choice.providerId);
    if (row?.mode === 'oauth') {
      try {
        return [
          {
            apiKey: await this.oauth.accessTokenFor(userId, row),
            baseUrl: choice.baseUrl,
            model: choice.model,
          },
        ];
      } catch {
        return [];
      }
    }
    if (row?.mode !== 'subscription') {
      return [
        { apiKey: this.openKey(choice.secretCipher), baseUrl: choice.baseUrl, model: choice.model },
      ];
    }
    const chain: ScriptCredentials[] = [];
    const offered = isProviderOffered({ id: row.providerId, authKind: 'subscription' });
    const endpoint = offered ? await this.subscriptions.endpoint(userId).catch(() => null) : null;
    if (endpoint) {
      chain.push({
        apiKey: endpoint.token,
        baseUrl: endpoint.baseUrl,
        model: choice.model,
        timeoutMs: SUBSCRIPTION_TIMEOUT_MS,
      });
    }
    const backup = chooseScriptConnection(
      rows.filter((candidate) => candidate.mode !== 'subscription' && candidate.mode !== 'oauth'),
    );
    if (backup.kind === 'key') {
      chain.push({
        apiKey: this.openKey(backup.secretCipher),
        baseUrl: backup.baseUrl,
        model: backup.model,
        fallbackFromSubscription: true,
      });
    }
    return chain;
  }

  /**
   * The user's own still key: Grok, then OpenAI, then Gemini. A text-only provider
   * is ignored, and there is no deployment fallback.
   */
  async credentialsForImages(
    userId: number,
  ): Promise<{ providerId: ImageProviderId; apiKey: string; baseUrl: string } | null> {
    const rows = await this.repository.listForUser(userId);
    const usable = IMAGE_PROVIDER_IDS.map((providerId) =>
      rows.find(
        (row) =>
          row.providerId === providerId && row.secretCipher !== null && row.status !== 'INVALID',
      ),
    ).find((row) => row !== undefined);
    if (!usable?.secretCipher) {
      return null;
    }
    return {
      providerId: usable.providerId as ImageProviderId,
      apiKey: this.cipher.decrypt(usable.secretCipher),
      baseUrl: usable.baseUrl,
    };
  }

  /** The user's Tavily key for the research workshop, or `null` when not connected or broken. */
  async credentialsForSearch(userId: number) {
    const row = (await this.repository.listForUser(userId)).find(
      candidate =>
        candidate.providerId === TAVILY_PROVIDER_ID &&
        candidate.secretCipher !== null,
    );
    if (!row?.secretCipher || row.status === 'INVALID') return null;
    const apiKey = this.cipher.decrypt(row.secretCipher);
    return { apiKey, baseUrl: row.baseUrl };
  }

  /** Root overview: who connected what, without any secret. */
  async overview(): Promise<
    Array<{ userId: number; providerId: string; status: string; email: string; model: string }>
  > {
    return this.repository.listAll();
  }

  /** The official agent behind a subscription: download, sign-in and account. */
  subscription(
    userId: number,
    providerId: string,
    action?: SubscriptionAction,
    code?: string,
  ): Promise<SubscriptionEngineView> {
    return this.subscriptions.engine(userId, providerId, action, code);
  }

  private async viewOf(userId: number, providerId: string): Promise<AiProviderView> {
    const view = (await this.providers(userId)).find((provider) => provider.id === providerId);
    if (!view?.connected) {
      throw new NotFoundException(`No hay conexión guardada para ${providerId}`);
    }
    return view;
  }
}
