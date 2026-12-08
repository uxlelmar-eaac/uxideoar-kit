import {
  AI_PROVIDERS,
  AiConnectionRuleViolationError,
  GOOGLE_PROVIDER_ID,
  vertexBaseUrl,
  assertAiConnectInput,
  assertBaseUrl,
  chooseImageProviderId,
  chooseScriptConnection,
  findAiProvider,
  type StoredAiConnection,
} from './ai-provider';

describe('AI_PROVIDERS', () => {
  it('keeps unique ids and a documented way to authenticate', () => {
    const ids = AI_PROVIDERS.map((provider) => provider.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(AI_PROVIDERS.every((provider) => provider.docsUrl.startsWith('https://'))).toBe(true);
  });

  it('finds a provider by id and returns null for an unknown one', () => {
    expect(findAiProvider('grok')?.name).toContain('Grok');
    expect(findAiProvider('skynet')).toBeNull();
  });

  it('offers no engine of the platform itself', () => {
    expect(findAiProvider('uxideoar')).toBeNull();
  });

  it('gives every key provider of the official four a guided setup', () => {
    for (const id of ['grok', 'openai', 'anthropic', GOOGLE_PROVIDER_ID]) {
      expect(findAiProvider(id)?.setupSteps?.length).toBeGreaterThan(0);
    }
    expect(findAiProvider('anthropic')).toMatchObject({ verifyPath: '/models', keyHeader: 'x-api-key' });
  });
});

describe('assertBaseUrl', () => {
  it('trims trailing slashes and accepts http(s)', () => {
    expect(assertBaseUrl('https://api.x.ai/v1///')).toBe('https://api.x.ai/v1');
    expect(assertBaseUrl('http://127.0.0.1:11434/v1')).toBe('http://127.0.0.1:11434/v1');
  });

  it('rejects another scheme and embedded credentials', () => {
    expect(() => assertBaseUrl('ftp://api.x.ai')).toThrow(AiConnectionRuleViolationError);
    expect(() => assertBaseUrl('https://user:pass@api.x.ai')).toThrow(/credenciales/);
    expect(() => assertBaseUrl('no-es-una-url')).toThrow(AiConnectionRuleViolationError);
  });
});

describe('assertAiConnectInput', () => {
  const grok = findAiProvider('grok')!;
  const local = findAiProvider('local')!;

  it('requires a plausible key for an API provider', () => {
    expect(() => assertAiConnectInput(grok, { apiKey: 'corta' })).toThrow(/incompleta/);
    expect(() => assertAiConnectInput(grok, { apiKey: 'xai-clave de prueba' })).toThrow(/espacios/);
  });

  it('accepts a key and falls back to the provider defaults', () => {
    expect(assertAiConnectInput(grok, { apiKey: 'xai-clave-de-prueba' })).toEqual({
      apiKey: 'xai-clave-de-prueba',
      baseUrl: 'https://api.x.ai/v1',
      model: 'grok-4',
    });
  });

  it('lets a local provider connect without a key', () => {
    expect(assertAiConnectInput(local, {})).toEqual({
      apiKey: null,
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'llama3.1',
    });
  });

  it('builds the Vertex url from the project and region on an OAuth provider', () => {
    const google = findAiProvider(GOOGLE_PROVIDER_ID)!;
    expect(google.authKind).toBe('oauth');
    expect(assertAiConnectInput(google, { projectId: 'mi-proyecto-1', location: 'us-central1' })).toEqual({
      apiKey: null,
      baseUrl: vertexBaseUrl('mi-proyecto-1', 'us-central1'),
      model: 'google/gemini-2.5-flash',
    });
    expect(vertexBaseUrl('mi-proyecto-1', 'us-central1')).toBe(
      'https://us-central1-aiplatform.googleapis.com/v1/projects/mi-proyecto-1/locations/us-central1/endpoints/openapi',
    );
    expect(assertAiConnectInput(google, { projectId: 'mi-proyecto-1' }).baseUrl).toBe(
      'https://aiplatform.googleapis.com/v1/projects/mi-proyecto-1/locations/global/endpoints/openapi',
    );
  });

  it('rejects a key, a bad project or an unknown region on an OAuth provider', () => {
    const google = findAiProvider(GOOGLE_PROVIDER_ID)!;
    expect(() => assertAiConnectInput(google, { apiKey: 'ya29.token-robado', projectId: 'mi-proyecto-1' })).toThrow(
      expect.objectContaining({ code: 'oauth_rejects_key' }),
    );
    expect(() => assertAiConnectInput(google, { projectId: '../../evil' })).toThrow(
      expect.objectContaining({ code: 'project_invalid' }),
    );
    expect(() => assertAiConnectInput(google, { projectId: 'mi-proyecto-1', location: 'evil.com/x' })).toThrow(
      expect.objectContaining({ code: 'location_invalid' }),
    );
  });

  it('never takes a key or a url for a subscription: it is a sign-in', () => {
    const claude = findAiProvider('claude-subscription')!;
    expect(claude.authKind).toBe('subscription');
    expect(claude.baseUrl).toBeNull();
    expect(() => assertAiConnectInput(claude, { apiKey: 'sk-ant-una-llave' })).toThrow(
      expect.objectContaining({ code: 'subscription_sign_in' }),
    );
  });

  it('offers the four subscriptions, each pinned to its official agent', () => {
    expect(
      ['claude-subscription', 'chatgpt-subscription', 'grok-subscription', 'antigravity-subscription'].map(
        (id) => [findAiProvider(id)?.defaultModel, findAiProvider(id)?.verifyPath],
      ),
    ).toEqual([
      ['claude-code', '/models/claude-code'],
      ['codex', '/models/codex'],
      ['grok-build', '/models/grok-build'],
      ['antigravity', '/models/antigravity'],
    ]);
  });

  it('takes an override of the base url, validated', () => {
    expect(assertAiConnectInput(local, { baseUrl: 'http://192.168.0.50:11434/v1' }).baseUrl).toBe(
      'http://192.168.0.50:11434/v1',
    );
    expect(() => assertAiConnectInput(local, { baseUrl: 'file:///etc/passwd' })).toThrow(
      AiConnectionRuleViolationError,
    );
  });
});

const stored = (overrides: Partial<StoredAiConnection>): StoredAiConnection => ({
  providerId: 'openai',
  secretCipher: 'cipher',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  status: 'OK',
  scriptSlot: false,
  ...overrides,
});

describe('chooseScriptConnection', () => {
  const key = stored({});

  it('keeps the first usable key when nobody picked a slot', () => {
    expect(chooseScriptConnection([stored({ providerId: 'grok' }), key])).toMatchObject({
      kind: 'key',
      providerId: 'grok',
    });
  });

  it('uses the chosen key instead of an earlier one', () => {
    expect(
      chooseScriptConnection([
        stored({ providerId: 'grok' }),
        stored({ providerId: 'openai', scriptSlot: true }),
      ]),
    ).toMatchObject({ kind: 'key', providerId: 'openai' });
  });

  it('falls through to another key when the chosen one failed', () => {
    expect(
      chooseScriptConnection([
        stored({ providerId: 'grok', scriptSlot: true, status: 'INVALID' }),
        key,
      ]),
    ).toMatchObject({ kind: 'key', providerId: 'openai' });
  });

  it('drafts with a local server even though it stores no key', () => {
    expect(
      chooseScriptConnection([stored({ providerId: 'local', secretCipher: null })]),
    ).toMatchObject({ kind: 'key', providerId: 'local', secretCipher: null });
    expect(chooseScriptConnection([stored({ providerId: 'openai', secretCipher: null })])).toEqual(
      { kind: 'none' },
    );
  });

  it('never drafts with a voice-only key such as ElevenLabs', () => {
    expect(
      chooseScriptConnection([
        stored({ providerId: 'elevenlabs', scriptSlot: true }),
        stored({ providerId: 'openai' }),
      ]),
    ).toMatchObject({ kind: 'key', providerId: 'openai' });
  });

  it('has nothing to draft with when no key works', () => {
    expect(chooseScriptConnection([])).toEqual({ kind: 'none' });
    expect(chooseScriptConnection([stored({ status: 'INVALID' })])).toEqual({ kind: 'none' });
  });
});

describe('chooseImageProviderId', () => {
  it('prefers grok over openai and skips an invalid key', () => {
    expect(
      chooseImageProviderId([
        stored({ providerId: 'grok', status: 'INVALID' }),
        stored({ providerId: 'openai' }),
      ]),
    ).toBe('openai');
    expect(
      chooseImageProviderId([stored({ providerId: 'openai' }), stored({ providerId: 'grok' })]),
    ).toBe('grok');
  });

  it('accepts ChatGPT, SuperGrok and Antigravity plans after keys, not Claude', () => {
    expect(chooseImageProviderId([stored({ providerId: 'chatgpt-subscription' })])).toBe(
      'chatgpt-subscription',
    );
    expect(chooseImageProviderId([stored({ providerId: 'grok-subscription' })])).toBe(
      'grok-subscription',
    );
    expect(chooseImageProviderId([stored({ providerId: 'antigravity-subscription' })])).toBe(
      'antigravity-subscription',
    );
    expect(chooseImageProviderId([stored({ providerId: 'claude-subscription' })])).toBeNull();
    expect(
      chooseImageProviderId([
        stored({ providerId: 'chatgpt-subscription' }),
        stored({ providerId: 'openai' }),
      ]),
    ).toBe('openai');
  });
});