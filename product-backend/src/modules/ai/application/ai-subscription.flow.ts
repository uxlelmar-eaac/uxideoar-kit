import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  SUBSCRIPTION_SECRET_MARKER,
  findAiProvider,
  isProviderOffered,
  type AiProvider,
} from '../domain/ai-provider';
import { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import {
  SubscriptionAgents,
  SubscriptionAgentsError,
  type SubscriptionAction,
  type SubscriptionEngineView,
} from '../infrastructure/subscription-agents';
import type { AiVerifyResult } from './ai-connection.view';

/** An official agent answers slower than an API; the agents process itself stops at 170 s. */
export const SUBSCRIPTION_TIMEOUT_MS = 180_000;

/**
 * The official agent behind a subscription, per user. The connection row
 * follows the account: it exists while the account is signed in, so the
 * studio can draft with it.
 */
export class AiSubscriptionFlow {
  constructor(
    private readonly repository: AiConnectionRepository,
    private readonly agents: SubscriptionAgents | null,
  ) {}

  /** Download, sign-in and account for one subscription. */
  async engine(
    userId: number,
    providerId: string,
    action?: SubscriptionAction,
    code?: string,
  ): Promise<SubscriptionEngineView> {
    const provider = findAiProvider(providerId);
    if (!provider || provider.authKind !== 'subscription' || !provider.defaultModel) {
      throw new NotFoundException(`El proveedor ${providerId} no es una suscripción.`);
    }
    if (action !== 'logout' && !isProviderOffered(provider)) {
      throw new ForbiddenException(
        `${provider.name} está desactivado en este servidor: sus términos no permiten usar la suscripción desde otra aplicación. Conecta una llave de API.`,
      );
    }
    let engine: SubscriptionEngineView;
    try {
      engine = await this.requireAgents().engine(userId, provider.defaultModel, action, code);
    } catch (cause) {
      if (cause instanceof SubscriptionAgentsError) {
        if (cause.status === 400) throw new BadRequestException(cause.message);
        throw new ServiceUnavailableException(cause.message);
      }
      throw cause;
    }
    await this.syncRow(userId, provider, engine);
    return engine;
  }

  async verify(userId: number, provider: AiProvider): Promise<AiVerifyResult> {
    const error = await this.requireAgents().check(userId, provider.defaultModel ?? '');
    await this.repository.markVerified(userId, provider.id, error);
    return error
      ? { status: 'INVALID', message: error }
      : { status: 'OK', message: 'La suscripción responde.' };
  }

  async logout(userId: number, provider: AiProvider | null): Promise<void> {
    if (provider?.defaultModel && this.agents) {
      await this.agents.engine(userId, provider.defaultModel, 'logout').catch(() => undefined);
    }
  }

  /** Loopback endpoint that speaks OpenAI for this user's agents, or `null` without agents. */
  async endpoint(userId: number): Promise<{ token: string; baseUrl: string } | null> {
    if (!this.agents) {
      return null;
    }
    return this.agents.endpointFor(userId);
  }

  private async syncRow(
    userId: number,
    provider: AiProvider,
    engine: SubscriptionEngineView,
  ): Promise<void> {
    const row = await this.repository.findForUser(userId, provider.id);
    if (engine.account.connected && (!row || row.status !== 'OK')) {
      if (!row) {
        await this.repository.upsert(userId, {
          providerId: provider.id,
          mode: 'subscription',
          secretCipher: SUBSCRIPTION_SECRET_MARKER,
          baseUrl: '',
          model: provider.defaultModel ?? '',
        });
      }
      await this.repository.markVerified(userId, provider.id, null);
      return;
    }
    const signedOut =
      engine.installed && !engine.account.connected && !engine.account.connecting && !engine.account.error;
    if (row && signedOut) {
      await this.repository.delete(userId, provider.id);
    }
  }

  private requireAgents(): SubscriptionAgents {
    if (!this.agents) {
      throw new ServiceUnavailableException('Este servidor no tiene los agentes de suscripción.');
    }
    return this.agents;
  }
}
