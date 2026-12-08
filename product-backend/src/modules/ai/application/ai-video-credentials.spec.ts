import { AiVideoCredentials, gpuDailyClipsPerUser, openGpuCredentials } from './ai-video-credentials';

const rows = (providerIds: string[]) =>
  providerIds.map((providerId) => ({ providerId, secretCipher: `cipher-${providerId}`, status: 'VALID', baseUrl: `https://${providerId}` }));

const credentialsWith = (providerIds: string[], gpuClipsToday = 0) =>
  new AiVideoCredentials(
    { listForUser: async () => rows(providerIds), countClipsSince: async () => gpuClipsToday } as never,
    { decrypt: (value: string) => value.replace('cipher-', 'key-') } as never,
  );

describe('AiVideoCredentials', () => {
  const previous = { url: process.env.GPU_WORKER_URL, token: process.env.GPU_WORKER_TOKEN };

  afterEach(() => {
    for (const [name, value] of [['GPU_WORKER_URL', previous.url], ['GPU_WORKER_TOKEN', previous.token]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('lists the user keys first and the GPU worker last when the deployment has one', async () => {
    delete process.env.GPU_WORKER_URL;
    await expect(credentialsWith(['gemini']).providers(1)).resolves.toEqual(['gemini']);
    process.env.GPU_WORKER_URL = 'http://gpu:4300';
    await expect(credentialsWith(['gemini', 'grok']).providers(1)).resolves.toEqual(['grok', 'gemini', 'open-gpu']);
  });

  it('falls back to the GPU worker when the user has no clip key', async () => {
    process.env.GPU_WORKER_URL = 'http://gpu:4300/';
    process.env.GPU_WORKER_TOKEN = 'worker-token';
    await expect(credentialsWith([]).credentialsFor(1)).resolves.toEqual({
      providerId: 'open-gpu',
      apiKey: 'worker-token',
      baseUrl: 'http://gpu:4300',
    });
    await expect(credentialsWith(['grok']).credentialsFor(1, 'open-gpu')).resolves.toMatchObject({ providerId: 'open-gpu' });
    await expect(credentialsWith(['grok']).credentialsFor(1)).resolves.toMatchObject({ providerId: 'grok', apiKey: 'key-grok' });
  });

  it('has no deployment credentials without GPU_WORKER_URL', () => {
    delete process.env.GPU_WORKER_URL;
    expect(openGpuCredentials()).toBeNull();
  });

  describe('daily GPU allowance', () => {
    const previousAllowance = process.env.GPU_DAILY_CLIPS_PER_USER;
    afterEach(() => {
      if (previousAllowance === undefined) delete process.env.GPU_DAILY_CLIPS_PER_USER;
      else process.env.GPU_DAILY_CLIPS_PER_USER = previousAllowance;
    });

    it('stops offering the GPU worker once the user spent the day allowance', async () => {
      process.env.GPU_WORKER_URL = 'http://gpu:4300';
      process.env.GPU_DAILY_CLIPS_PER_USER = '5';
      await expect(credentialsWith(['grok'], 4).providers(1)).resolves.toEqual(['grok', 'open-gpu']);
      await expect(credentialsWith(['grok'], 5).providers(1)).resolves.toEqual(['grok']);
      await expect(credentialsWith([], 5).credentialsFor(1, 'open-gpu')).resolves.toBeNull();
    });

    it('treats 0 as no limit and falls back to the default for bad values', async () => {
      process.env.GPU_WORKER_URL = 'http://gpu:4300';
      process.env.GPU_DAILY_CLIPS_PER_USER = '0';
      await expect(credentialsWith([], 10_000).providers(1)).resolves.toEqual(['open-gpu']);
      expect(gpuDailyClipsPerUser('abc')).toBe(30);
      expect(gpuDailyClipsPerUser('')).toBe(30);
    });
  });
});
