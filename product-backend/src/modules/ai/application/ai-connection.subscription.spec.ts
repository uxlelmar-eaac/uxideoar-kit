import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  AiConnectionRecord,
  AiConnectionRepository,
} from '../infrastructure/ai-connection.repository';
import { SecretCipher } from '../infrastructure/secret-cipher';
import {
  SubscriptionAgentsError,
  sanitizeEngine,
  type SubscriptionAgents,
  type SubscriptionEngineView,
} from '../infrastructure/subscription-agents';
import { AiConnectionService } from './ai-connection.service';

const USER_ID = 3;
const cipher = new SecretCipher('clave-de-prueba-suficientemente-larga');

function engineView(
  patch: Partial<SubscriptionEngineView['account']> = {},
): SubscriptionEngineView {
  return sanitizeEngine({
    installed: true,
    account: { connected: false, ...patch },
  });
}

function memoryRepository() {
  const rows = new Map<string, AiConnectionRecord>();
  const repository = {
    listForUser: jest.fn(() => Promise.resolve([...rows.values()])),
    findForUser: jest.fn((_userId: number, providerId: string) =>
      Promise.resolve(rows.get(providerId) ?? null),
    ),
    upsert: jest.fn(
      (
        _userId: number,
        row: Partial<AiConnectionRecord> & { providerId: string },
      ) => {
        rows.set(row.providerId, {
          status: 'UNVERIFIED',
          scriptSlot: false,
          lastVerifiedAt: null,
          lastError: null,
          accessCipher: null,
          accessExpiresAt: null,
          oauthSubject: null,
          ...row,
        } as AiConnectionRecord);
        return Promise.resolve(rows.get(row.providerId));
      },
    ),
    markVerified: jest.fn(
      (_userId: number, providerId: string, error: string | null) => {
        const row = rows.get(providerId);
        if (row)
          rows.set(providerId, {
            ...row,
            status: error ? 'INVALID' : 'OK',
            lastError: error,
          });
        return Promise.resolve();
      },
    ),
    delete: jest.fn((_userId: number, providerId: string) =>
      Promise.resolve(rows.delete(providerId)),
    ),
  };
  return { rows, repository };
}

function setup(engine: SubscriptionEngineView = engineView()) {
  const memory = memoryRepository();
  const agents = {
    engine: jest.fn(() => Promise.resolve(engine)),
    check: jest.fn(() => Promise.resolve(null)),
    endpointFor: jest.fn(() =>
      Promise.resolve({
        baseUrl: 'http://127.0.0.1:40123/u/3/v1',
        token: 'token-interno',
      }),
    ),
  };
  const service = new AiConnectionService(
    memory.repository as unknown as AiConnectionRepository,
    cipher,
    undefined,
    null,
    agents as unknown as SubscriptionAgents,
  );
  return { ...memory, agents, service };
}

describe('AiConnectionService · subscriptions', () => {
  const previousAgents = process.env.AI_SUBSCRIPTION_AGENTS;
  beforeAll(() => {
    process.env.AI_SUBSCRIPTION_AGENTS = 'all';
  });
  afterAll(() => {
    if (previousAgents === undefined) delete process.env.AI_SUBSCRIPTION_AGENTS;
    else process.env.AI_SUBSCRIPTION_AGENTS = previousAgents;
  });

  it('saves the connection once the account is signed in, with no secret of the vendor', async () => {
    const { service, rows, agents } = setup(
      engineView({ connected: true, who: 'ana@ejemplo.com' }),
    );

    const view = await service.subscription(USER_ID, 'claude-subscription');

    expect(agents.engine).toHaveBeenCalledWith(
      USER_ID,
      'claude-code',
      undefined,
      undefined,
    );
    expect(view.account.who).toBe('ana@ejemplo.com');
    expect(rows.get('claude-subscription')).toMatchObject({
      mode: 'subscription',
      model: 'claude-code',
      status: 'OK',
    });
    const [provider] = (await service.providers(USER_ID)).filter(
      p => p.id === 'claude-subscription',
    );
    expect(provider).toMatchObject({
      connected: true,
      keyHint: null,
      scriptSelection: 'automatic',
    });
  });

  it('drafts through the agents process for that user', async () => {
    const { service } = setup(engineView({ connected: true }));
    await service.subscription(USER_ID, 'chatgpt-subscription');

    await expect(service.credentialsForScripts(USER_ID)).resolves.toEqual({
      apiKey: 'token-interno',
      baseUrl: 'http://127.0.0.1:40123/u/3/v1',
      model: 'codex',
      timeoutMs: 180_000,
    });
  });

  it('forgets the connection when the account signs out', async () => {
    const { service, rows } = setup(engineView({ connected: true }));
    await service.subscription(USER_ID, 'grok-subscription');
    const signedOut = setup(engineView());
    signedOut.rows.set('grok-subscription', rows.get('grok-subscription')!);

    await signedOut.service.subscription(
      USER_ID,
      'grok-subscription',
      'logout',
    );

    expect(signedOut.rows.has('grok-subscription')).toBe(false);
  });

  it('passes the pasted code to the agent', async () => {
    const { service, agents } = setup(
      engineView({
        connecting: { url: 'https://claude.com/x', needsCode: true },
      } as never),
    );
    await service.subscription(
      USER_ID,
      'claude-subscription',
      'code',
      'abc#123',
    );
    expect(agents.engine).toHaveBeenCalledWith(
      USER_ID,
      'claude-code',
      'code',
      'abc#123',
    );
  });

  it('rejects api providers and keys on a subscription', async () => {
    const { service, agents } = setup();
    await expect(
      service.subscription(USER_ID, 'openai'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.connect(USER_ID, 'claude-subscription', {
        apiKey: 'sk-ant-una-llave',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    agents.engine.mockRejectedValueOnce(
      new SubscriptionAgentsError('El código no es válido.', 400),
    );
    await expect(
      service.subscription(USER_ID, 'claude-subscription', 'code', 'x'),
    ).rejects.toBeInstanceOf(BadRequestException);
    agents.engine.mockRejectedValueOnce(
      new SubscriptionAgentsError('Los agentes no respondieron.', 503),
    );
    await expect(
      service.subscription(USER_ID, 'claude-subscription'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('sanitizeEngine', () => {
  it('drops sign-in links that are not https and unknown fields', () => {
    const view = sanitizeEngine({
      account: {
        connecting: { url: 'javascript:alert(1)', userCode: 'ZYV7-VK56' },
        secret: 'x',
      },
    });
    expect(view.account.connecting).toEqual({
      url: null,
      userCode: 'ZYV7-VK56',
      needsCode: false,
      codeSent: false,
      starting: false,
    });
    expect(JSON.stringify(view)).not.toContain('secret');
  });

  describe('script credential chain', () => {
    const withBackupKey = (rows: Map<string, AiConnectionRecord>) =>
      rows.set('openai', {
        providerId: 'openai',
        mode: 'key',
        secretCipher: cipher.encrypt('sk-respaldo'),
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        status: 'OK',
        scriptSlot: false,
      } as AiConnectionRecord);

    it('puts the API key behind the subscription, flagged as a fallback', async () => {
      const { service, rows } = setup(engineView({ connected: true }));
      await service.subscription(USER_ID, 'claude-subscription');
      withBackupKey(rows);

      const chain = await service.scriptCredentialChain(USER_ID);

      expect(chain.map((entry) => entry.apiKey)).toEqual(['token-interno', 'sk-respaldo']);
      expect(chain[0].fallbackFromSubscription).toBeUndefined();
      expect(chain[1]).toMatchObject({ model: 'gpt-4o-mini', fallbackFromSubscription: true });
    });

    it('drafts with the key when the agents process is down', async () => {
      const { service, rows, agents } = setup(engineView({ connected: true }));
      await service.subscription(USER_ID, 'claude-subscription');
      withBackupKey(rows);
      agents.endpointFor.mockRejectedValue(new Error('agents process is down'));

      await expect(service.credentialsForScripts(USER_ID)).resolves.toMatchObject({
        apiKey: 'sk-respaldo',
        fallbackFromSubscription: true,
      });
    });

    it('has no backup when the user only has the subscription', async () => {
      const { service } = setup(engineView({ connected: true }));
      await service.subscription(USER_ID, 'claude-subscription');

      await expect(service.scriptCredentialChain(USER_ID)).resolves.toHaveLength(1);
    });
  });

  describe('agents turned off by AI_SUBSCRIPTION_AGENTS', () => {
    beforeEach(() => {
      process.env.AI_SUBSCRIPTION_AGENTS = 'claude-subscription';
    });
    afterEach(() => {
      process.env.AI_SUBSCRIPTION_AGENTS = 'all';
    });

    const offeredSubscriptions = async (service: AiConnectionService) =>
      (await service.providers(USER_ID))
        .filter((provider) => provider.authKind === 'subscription')
        .map((provider) => provider.id);

    it('offers every subscription agent when the variable is unset', async () => {
      delete process.env.AI_SUBSCRIPTION_AGENTS;
      const { service } = setup();

      expect(await offeredSubscriptions(service)).toEqual([
        'claude-subscription',
        'chatgpt-subscription',
        'grok-subscription',
        'antigravity-subscription',
      ]);
    });

    it('offers only the listed agents', async () => {
      const { service } = setup();

      expect(await offeredSubscriptions(service)).toEqual(['claude-subscription']);
    });

    it('refuses to sign in to a disabled agent but still lets the user sign out', async () => {
      const { service } = setup(engineView({ connected: true }));

      await expect(service.subscription(USER_ID, 'antigravity-subscription')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.subscription(USER_ID, 'antigravity-subscription', 'logout'),
      ).resolves.toBeDefined();
    });

    it('drafts with the API key when the slot holds a disabled subscription', async () => {
      process.env.AI_SUBSCRIPTION_AGENTS = 'all';
      const { service, rows, agents } = setup(engineView({ connected: true }));
      await service.subscription(USER_ID, 'chatgpt-subscription');
      rows.set('openai', {
        providerId: 'openai',
        mode: 'key',
        secretCipher: cipher.encrypt('sk-respaldo'),
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        status: 'OK',
        scriptSlot: false,
      } as AiConnectionRecord);
      process.env.AI_SUBSCRIPTION_AGENTS = 'claude-subscription';

      const chain = await service.scriptCredentialChain(USER_ID);

      expect(chain.map((entry) => entry.apiKey)).toEqual(['sk-respaldo']);
      expect(agents.endpointFor).not.toHaveBeenCalled();
    });
  });
});
