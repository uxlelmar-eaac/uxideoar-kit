import { BadRequestException } from '@nestjs/common';
import { PENDING_PROJECT_STATUS, vertexBaseUrl } from '../domain/ai-provider';
import type {
  AiConnectionRecord,
  AiConnectionRepository,
} from '../infrastructure/ai-connection.repository';
import { GoogleGrantRevokedError, GoogleOAuthClient } from '../infrastructure/google-oauth.client';
import { SecretCipher } from '../infrastructure/secret-cipher';
import { AiConnectionService } from './ai-connection.service';

const USER_ID = 7;
const cipher = new SecretCipher('clave-de-prueba-suficientemente-larga');

/** In-memory repository: enough of Prisma's behavior for the OAuth paths. */
function memoryRepository() {
  const rows = new Map<string, AiConnectionRecord>();
  const put = (providerId: string, patch: Partial<AiConnectionRecord>) => {
    const current = rows.get(providerId) ?? {
      providerId,
      mode: 'oauth',
      secretCipher: null,
      baseUrl: '',
      model: '',
      status: 'UNVERIFIED',
      scriptSlot: false,
      lastVerifiedAt: null,
      lastError: null,
      accessCipher: null,
      accessExpiresAt: null,
      oauthSubject: null,
    };
    rows.set(providerId, { ...current, ...patch });
  };
  const repository = {
    listForUser: jest.fn(async () => [...rows.values()]),
    findForUser: jest.fn(async (_userId: number, providerId: string) => rows.get(providerId) ?? null),
    saveOAuthSignIn: jest.fn(async (_userId: number, signIn: Record<string, unknown>) => {
      put(signIn.providerId as string, {
        mode: 'oauth',
        secretCipher: signIn.refreshCipher as string,
        accessCipher: signIn.accessCipher as string,
        accessExpiresAt: signIn.accessExpiresAt as Date,
        oauthSubject: signIn.oauthSubject as string | null,
        model: signIn.model as string,
        status: signIn.status as string,
        baseUrl: '',
      });
    }),
    bindOAuthTarget: jest.fn(
      async (_userId: number, providerId: string, target: { baseUrl: string; model: string }) => {
        put(providerId, { ...target, status: 'UNVERIFIED' });
      },
    ),
    saveAccessToken: jest.fn(
      async (_userId: number, providerId: string, accessCipher: string, accessExpiresAt: Date) => {
        put(providerId, { accessCipher, accessExpiresAt });
      },
    ),
    markVerified: jest.fn(async (_userId: number, providerId: string, error: string | null) => {
      put(providerId, { status: error ? 'INVALID' : 'OK', lastError: error });
    }),
    delete: jest.fn(async (_userId: number, providerId: string) => rows.delete(providerId)),
  };
  return { rows, put, repository };
}

function googleDouble() {
  return {
    buildAuthorizeUrl: jest.fn((state: string, challenge: string) =>
      `https://accounts.google.com/o/oauth2/v2/auth?state=${state}&code_challenge=${challenge}`,
    ),
    exchangeCode: jest.fn(async () => ({
      accessToken: 'ya29.primero',
      refreshToken: '1//refresh',
      expiresAt: new Date(Date.now() + 3_600_000),
    })),
    refresh: jest.fn(async () => ({
      accessToken: 'ya29.renovado',
      refreshToken: null,
      expiresAt: new Date(Date.now() + 3_600_000),
    })),
    revoke: jest.fn(async () => undefined),
    email: jest.fn(async () => 'persona@gmail.com'),
    listProjects: jest.fn(async () => [{ projectId: 'mi-proyecto-1', name: 'Mi proyecto' }]),
  };
}

function setup() {
  const memory = memoryRepository();
  const google = googleDouble();
  const fetchImpl = jest.fn(async () => new Response('{}', { status: 200 }));
  const service = new AiConnectionService(
    memory.repository as unknown as AiConnectionRepository,
    cipher,
    fetchImpl as unknown as typeof fetch,
    google as unknown as GoogleOAuthClient,
  );
  return { ...memory, google, fetchImpl, service };
}

const stateOf = (authorizeUrl: string): string => new URL(authorizeUrl).searchParams.get('state') ?? '';

describe('AiConnectionService · Google OAuth', () => {
  const previousSecret = process.env.JWT_SECRET;
  beforeAll(() => {
    process.env.JWT_SECRET = 'secreto-de-prueba-de-al-menos-treinta-y-dos';
  });
  afterAll(() => {
    process.env.JWT_SECRET = previousSecret;
  });

  it('signs in, keeps the tokens encrypted and waits for a project', async () => {
    const { service, rows, google } = setup();
    const { authorizeUrl } = service.startOAuth(USER_ID, 'google');

    const outcome = await service.completeOAuth('code-de-google', stateOf(authorizeUrl));

    expect(outcome).toEqual({ ok: true, providerId: 'google' });
    const verifier = google.exchangeCode.mock.calls[0] as unknown as [string, string];
    expect(verifier[1].length).toBeGreaterThanOrEqual(43);
    const row = rows.get('google')!;
    expect(row.status).toBe(PENDING_PROJECT_STATUS);
    expect(row.secretCipher).not.toContain('1//refresh');
    expect(cipher.decrypt(row.secretCipher!)).toBe('1//refresh');
    expect(row.oauthSubject).toBe('persona@gmail.com');
    await expect(service.credentialsForScripts(USER_ID)).resolves.toBeNull();
  });

  it('rejects a forged or missing state without calling Google', async () => {
    const { service, google } = setup();
    await expect(service.completeOAuth('code', 'no-es-un-jwt')).resolves.toEqual({
      ok: false,
      reason: 'oauth_state_invalid',
    });
    await expect(service.completeOAuth(undefined, undefined)).resolves.toMatchObject({ ok: false });
    expect(google.exchangeCode).not.toHaveBeenCalled();
  });

  it('binds the project and drafts with a refreshed access token', async () => {
    const { service, put, google } = setup();
    put('google', {
      secretCipher: cipher.encrypt('1//refresh'),
      accessCipher: cipher.encrypt('ya29.vencido'),
      accessExpiresAt: new Date(Date.now() - 1000),
      status: PENDING_PROJECT_STATUS,
      model: 'google/gemini-2.5-flash',
    });

    await service.connect(USER_ID, 'google', { projectId: 'mi-proyecto-1', location: 'us-central1' });
    const credentials = await service.credentialsForScripts(USER_ID);

    expect(credentials).toEqual({
      apiKey: 'ya29.renovado',
      baseUrl: vertexBaseUrl('mi-proyecto-1', 'us-central1'),
      model: 'google/gemini-2.5-flash',
    });
    expect(google.refresh).toHaveBeenCalledWith('1//refresh');
  });

  it('refuses a project before signing in', async () => {
    const { service } = setup();
    await expect(
      service.connect(USER_ID, 'google', { projectId: 'mi-proyecto-1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('verifies with a one-token completion against Vertex', async () => {
    const { service, put, fetchImpl, rows } = setup();
    put('google', {
      secretCipher: cipher.encrypt('1//refresh'),
      accessCipher: cipher.encrypt('ya29.vigente'),
      accessExpiresAt: new Date(Date.now() + 3_600_000),
      baseUrl: vertexBaseUrl('mi-proyecto-1', 'global'),
      model: 'google/gemini-2.5-flash',
    });

    await expect(service.verify(USER_ID, 'google')).resolves.toMatchObject({ status: 'OK' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${vertexBaseUrl('mi-proyecto-1', 'global')}/chat/completions`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ya29.vigente');
    expect(rows.get('google')!.status).toBe('OK');
  });

  it('marks the connection invalid when Google revoked the grant', async () => {
    const { service, put, google, rows } = setup();
    google.refresh.mockRejectedValueOnce(new GoogleGrantRevokedError());
    put('google', {
      secretCipher: cipher.encrypt('1//refresh'),
      baseUrl: vertexBaseUrl('mi-proyecto-1', 'global'),
      model: 'google/gemini-2.5-flash',
    });

    await expect(service.credentialsForScripts(USER_ID)).resolves.toBeNull();
    expect(rows.get('google')).toMatchObject({ status: 'INVALID', lastError: 'oauth_revoked' });
  });

  it('revokes the refresh token at Google on disconnect', async () => {
    const { service, put, google, rows } = setup();
    put('google', { secretCipher: cipher.encrypt('1//refresh') });

    await service.disconnect(USER_ID, 'google');

    expect(google.revoke).toHaveBeenCalledWith('1//refresh');
    expect(rows.has('google')).toBe(false);
  });
});

describe('AiConnectionService · Anthropic key verify', () => {
  it('sends the key in x-api-key with the API version', async () => {
    const memory = memoryRepository();
    memory.put('anthropic', {
      mode: 'api_key',
      secretCipher: cipher.encrypt('sk-ant-prueba'),
      baseUrl: 'https://api.anthropic.com/v1',
    });
    const fetchImpl = jest.fn(async () => new Response('{}', { status: 200 }));
    const service = new AiConnectionService(
      memory.repository as unknown as AiConnectionRepository,
      cipher,
      fetchImpl as unknown as typeof fetch,
      null,
    );

    await expect(service.verify(USER_ID, 'anthropic')).resolves.toMatchObject({ status: 'OK' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/models');
    expect(init.headers).toEqual({ 'x-api-key': 'sk-ant-prueba', 'anthropic-version': '2023-06-01' });
  });
});

describe('AiConnectionService · script slot', () => {
  it('refuses to draft scripts with a search or audio key', async () => {
    const memory = memoryRepository();
    memory.put('tavily', { mode: 'api_key', secretCipher: cipher.encrypt('tvly-prueba') });
    const focusScriptSlot = jest.fn();
    const service = new AiConnectionService(
      { ...memory.repository, focusScriptSlot } as unknown as AiConnectionRepository,
      cipher,
      fetch,
      null,
    );

    await expect(service.assignScriptSlot(USER_ID, 'tavily')).rejects.toMatchObject({
      response: { code: 'not_a_text_provider' },
    });
    expect(focusScriptSlot).not.toHaveBeenCalled();
  });
});
