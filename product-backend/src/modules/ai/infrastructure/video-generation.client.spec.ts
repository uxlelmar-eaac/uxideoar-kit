import { VideoGenerationClient, VideoGenerationRequestError } from './video-generation.client';

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    arrayBuffer: async () => new ArrayBuffer(0),
  }) as unknown as Response;

const bytesResponse = (text: string) =>
  ({
    ok: true,
    status: 200,
    json: async () => null,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer,
  }) as unknown as Response;

const request = {
  image: Buffer.from('png'),
  mimeType: 'image/png',
  prompt: 'Slow push in, leaves move.',
  seconds: 8,
  aspectRatio: '16:9' as const,
};

const grok = { providerId: 'grok' as const, apiKey: 'xai-key', baseUrl: 'https://api.x.ai/v1/' };
const gemini = {
  providerId: 'gemini' as const,
  apiKey: 'g-key',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
};

const clientWith = (responses: Response[], now: () => number = () => 0) => {
  const fetchImpl = jest.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error('unexpected request');
    return next;
  });
  const sleep = jest.fn(async () => undefined);
  return { client: new VideoGenerationClient(fetchImpl as never, sleep, now), fetchImpl, sleep };
};

describe('VideoGenerationClient grok', () => {
  it('submits the still, polls until done and downloads the clip', async () => {
    const { client, fetchImpl, sleep } = clientWith([
      jsonResponse({ request_id: 'req-1' }),
      jsonResponse({ status: 'pending' }),
      jsonResponse({ status: 'done', video: { url: 'https://vidgen.x.ai/clip.mp4', duration: 8, respect_moderation: true } }),
      bytesResponse('mp4'),
    ]);

    const clip = await client.generate(grok, request);

    expect(clip.bytes.toString()).toBe('mp4');
    expect(clip.seconds).toBe(8);
    expect(sleep).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.x.ai/v1/videos/generations');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'grok-imagine-video-1.5', duration: 8, resolution: '720p' });
    expect(body.image.url).toBe(`data:image/png;base64,${Buffer.from('png').toString('base64')}`);
    expect((fetchImpl.mock.calls[1] as unknown as [string])[0]).toBe('https://api.x.ai/v1/videos/req-1');
  });

  it('fails on moderation or an expired job', async () => {
    for (const status of [
      { status: 'done', video: { url: 'https://vidgen.x.ai/c.mp4', respect_moderation: false } },
      { status: 'expired' },
    ]) {
      const { client } = clientWith([jsonResponse({ request_id: 'r' }), jsonResponse(status)]);
      await expect(client.generate(grok, request)).rejects.toBeInstanceOf(VideoGenerationRequestError);
    }
  });

  it('reports the provider message when the request is rejected', async () => {
    const { client } = clientWith([jsonResponse({ error: { message: 'insufficient credits' } }, 402)]);
    await expect(client.generate(grok, request)).rejects.toThrow('insufficient credits');
  });

  it('gives up after the wait limit', async () => {
    let clock = 0;
    const pending = Array.from({ length: 5 }, () => jsonResponse({ status: 'pending' }));
    const { client } = clientWith([jsonResponse({ request_id: 'r' }), ...pending], () => {
      clock += 5 * 60_000;
      return clock;
    });
    await expect(client.generate(grok, request)).rejects.toThrow('tardó demasiado');
  });
});

describe('VideoGenerationClient gemini', () => {
  it('asks Omni on the native API and decodes the clip', async () => {
    const data = Buffer.from('omni-mp4').toString('base64');
    const { client, fetchImpl } = clientWith([
      jsonResponse({ id: 'int-1', status: 'completed', steps: [{ content: [{ type: 'video', data }] }] }),
    ]);

    const clip = await client.generate(gemini, { ...request, aspectRatio: '9:16' });

    expect(clip.bytes.toString()).toBe('omni-mp4');
    expect(clip.seconds).toBe(8);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('g-key');
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: 'gemini-omni-1.2-flash',
      response_format: { type: 'video', aspect_ratio: '9:16', duration: '8s' },
    });
  });

  it('polls an interaction that is not finished yet', async () => {
    const data = Buffer.from('later').toString('base64');
    const { client, fetchImpl } = clientWith([
      jsonResponse({ id: 'int-2', status: 'in_progress' }),
      jsonResponse({ id: 'int-2', status: 'completed', steps: [{ content: [{ type: 'video', data }] }] }),
    ]);
    const clip = await client.generate(gemini, request);
    expect(clip.bytes.toString()).toBe('later');
    expect((fetchImpl.mock.calls[1] as unknown as [string])[0]).toContain('/interactions/int-2');
  });

  it('fails when the interaction ends without a video', async () => {
    const { client } = clientWith([jsonResponse({ id: 'int-3', status: 'completed', steps: [] })]);
    await expect(client.generate(gemini, request)).rejects.toThrow('no devolvió el video');
  });
});
