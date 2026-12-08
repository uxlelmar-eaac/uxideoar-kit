import { afterEach, describe, expect, it, vi } from 'vitest';
import { previewVoice } from './voice-library.api';

vi.mock('@/common/api/HttpClient', () => ({ httpClient: { refreshSession: vi.fn(async () => false) } }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('previewVoice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks again with the ticket while the clone is still speaking', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(202, { status: 'pending', ticket: 'abc', retryAfterMs: 1 }))
      .mockResolvedValueOnce(json(202, { status: 'pending', ticket: 'abc', retryAfterMs: 1 }))
      .mockResolvedValueOnce(new Response('mp3', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const blob = await previewVoice({ voiceId: 'lib:1', pitchSemitones: -3 });

    expect(await blob.text()).toBe('mp3');
    expect(fetchMock.mock.calls[0][0]).toBe('/backend/voices/library/preview');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[2][0]).toBe('/backend/voices/library/preview/abc');
    expect(fetchMock.mock.calls[2][1].method).toBe('GET');
  });

  it('turns the backend message into the error text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(503, { message: 'El motor de clonado no está disponible.' })));
    await expect(previewVoice({ voiceId: 'lib:1' })).rejects.toThrow('El motor de clonado no está disponible.');
  });
});
