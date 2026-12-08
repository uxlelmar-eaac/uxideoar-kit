import { AvatarRouteError } from '../domain/avatar-image-route';
import {
  GeminiAvatarRoute,
  GrokAvatarRoute,
  OpenAiAvatarRoute,
  geminiNativeBase,
  openAiCost,
} from './avatar-route.providers';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

const fakeFetch = (status: number, body: unknown) => {
  const calls: Array<{
    url: string;
    body: Record<string, unknown>;
    headers: Record<string, string>;
  }> = [];
  const impl = ((url: string, init: RequestInit) => {
    calls.push({
      url,
      body: JSON.parse(init.body as string) as Record<string, unknown>,
      headers: init.headers as Record<string, string>,
    });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  }) as unknown as typeof fetch;
  return { impl, calls };
};

const credentials = (baseUrl: string) => ({ apiKey: 'k', baseUrl });
const request = { prompt: 'p', references: [PNG], seed: 3 };

describe('avatar provider routes', () => {
  it('derives the native Gemini base from the OpenAI-compatible one', () => {
    expect(
      geminiNativeBase(
        'https://generativelanguage.googleapis.com/v1beta/openai/',
      ),
    ).toBe('https://generativelanguage.googleapis.com/v1beta');
  });

  it('Gemini sends references inline and reads the image part', async () => {
    const { impl, calls } = fakeFetch(200, {
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: 'image/png',
                  data: PNG.toString('base64'),
                },
              },
            ],
          },
        },
      ],
    });
    const result = await new GeminiAvatarRoute(
      credentials('http://fake/v1beta/openai'),
      impl,
    ).generate(request);
    expect(calls[0].url).toBe(
      'http://fake/v1beta/models/gemini-3.1-flash-image:generateContent',
    );
    expect(calls[0].headers['x-goog-api-key']).toBe('k');
    expect(JSON.stringify(calls[0].body)).toContain(
      '"responseModalities":["IMAGE"]',
    );
    expect(result.bytes.equals(PNG)).toBe(true);
  });

  it('Gemini blocked prompts are moderation failures', async () => {
    const { impl } = fakeFetch(200, {
      candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
    });
    await expect(
      new GeminiAvatarRoute(credentials('http://fake/v1beta'), impl).generate(
        request,
      ),
    ).rejects.toMatchObject({
      kind: 'moderation',
    });
  });

  it('Grok edits with one image as JSON', async () => {
    const { impl, calls } = fakeFetch(200, {
      data: [{ b64_json: PNG.toString('base64') }],
    });
    await new GrokAvatarRoute(credentials('http://fake/v1'), impl).generate(
      request,
    );
    expect(calls[0].url).toBe('http://fake/v1/images/edits');
    expect((calls[0].body.image as { url: string }).url).toMatch(
      /^data:image\/png;base64,/,
    );
  });

  it('Grok without references generates from text', async () => {
    const { impl, calls } = fakeFetch(200, {
      data: [{ b64_json: PNG.toString('base64') }],
    });
    await new GrokAvatarRoute(credentials('http://fake/v1'), impl).generate({
      ...request,
      references: [],
    });
    expect(calls[0].url).toBe('http://fake/v1/images/generations');
  });

  it('OpenAI asks for a transparent PNG and prices from usage', async () => {
    const { impl, calls } = fakeFetch(200, {
      data: [{ b64_json: PNG.toString('base64') }],
      usage: {
        output_tokens: 1000,
        input_tokens_details: { image_tokens: 500, text_tokens: 100 },
      },
    });
    const result = await new OpenAiAvatarRoute(
      credentials('http://fake/v1'),
      impl,
    ).generate(request);
    expect(calls[0].body.background).toBe('transparent');
    expect(calls[0].body.images).toHaveLength(1);
    expect(result.costUsd).toBeCloseTo(0.0345, 4);
  });

  it('quota errors carry their kind', async () => {
    const { impl } = fakeFetch(429, { error: { message: 'Rate limit' } });
    const failure = await new OpenAiAvatarRoute(
      credentials('http://fake/v1'),
      impl,
    )
      .generate(request)
      .catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(AvatarRouteError);
    expect((failure as AvatarRouteError).kind).toBe('quota');
  });

  it('openAiCost is null without usage', () => {
    expect(openAiCost(undefined)).toBeNull();
  });
});
