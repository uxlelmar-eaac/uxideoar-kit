import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { sniffImage } from '../../assets/domain/asset';
import { ImageGenerationService } from '../application/image-generation.service';
import {
  assertImagePrompt,
  imageModelFor,
  imageSizeParams,
  parseImageGeneration,
} from './image-generation';
import { ImageGenerationClient } from '../infrastructure/image-generation.client';

const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('image generation', () => {
  it('refuses a two-character prompt before any provider call', () => {
    expect(() => assertImagePrompt('ab')).toThrow(/3 y 1000/);
  });

  it('reads a base64 still and rejects a non-https url', () => {
    expect(parseImageGeneration({ data: [{ b64_json: PNG_B64 }] })).toEqual({ b64: PNG_B64 });
    expect(() => parseImageGeneration({ data: [{ url: 'http://example.test/a.png' }] })).toThrow(
      /no devolvió/,
    );
  });

  it('asks Grok for one 16:9 still and returns the decoded bytes', async () => {
    const fetchImpl = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ b64_json: PNG_B64 }] }),
    })) as unknown as typeof fetch;
    const client = new ImageGenerationClient(fetchImpl);

    const bytes = await client.generate(
      { providerId: 'grok', apiKey: 'xai-test', baseUrl: 'https://api.x.ai/v1' },
      'un faro al amanecer',
    );

    expect(imageModelFor('grok')).toBe('grok-imagine-image-2.0');
    expect(sniffImage(bytes)?.kind).toBe('IMAGE');
    const [url, init] = (fetchImpl as unknown as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.x.ai/v1/images/generations');
    expect(JSON.parse(String(init.body)).model).toBe('grok-imagine-image-2.0');
    expect(String((init.headers as Record<string, string>).Authorization)).toBe('Bearer xai-test');
  });

  it('asks each provider for the frame shape of the video', () => {
    expect(imageSizeParams('grok', 'portrait')).toEqual({ aspect_ratio: '9:16', resolution: '1k' });
    expect(imageSizeParams('openai', 'square')).toEqual({ size: '1024x1024' });
    expect(imageSizeParams('gemini', 'landscape')).toEqual({});
    expect(imageModelFor('gemini')).toBe('imagen-4.0-generate-001');
  });

  it('does not store a file when the user has no image key', async () => {
    const store = jest.fn();
    const service = new ImageGenerationService(
      { credentialsForImages: jest.fn(async () => null) } as never,
      { store } as never,
      new ImageGenerationClient(),
    );

    await expect(service.generate(7, 'un faro al amanecer')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(store).not.toHaveBeenCalled();
  });

  it('stores the decoded PNG when the provider answers', async () => {
    const store = jest.fn(async () => ({ id: 4, kind: 'IMAGE', name: 'faro.png' }));
    const fetchImpl = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ b64_json: PNG_B64 }] }),
    })) as unknown as typeof fetch;
    const service = new ImageGenerationService(
      {
        credentialsForImages: jest.fn(async () => ({
          providerId: 'openai',
          apiKey: 'sk-test',
          baseUrl: 'https://api.openai.com/v1',
        })),
      } as never,
      { store } as never,
      new ImageGenerationClient(fetchImpl),
    );

    await expect(service.generate(7, 'ab')).rejects.toBeInstanceOf(BadRequestException);
    const saved = await service.generate(7, 'un faro al amanecer');

    expect(saved).toEqual(expect.objectContaining({ kind: 'IMAGE' }));
    expect(store).toHaveBeenCalledWith(
      7,
      expect.any(Buffer),
      expect.stringMatching(/\.png$/),
      expect.objectContaining({ origin: 'ai_image', prompt: expect.any(String) }),
    );
  });
});
