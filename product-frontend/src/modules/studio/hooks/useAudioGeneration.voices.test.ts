import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isAudioNotConnected, loadProviderVoices } from './useAudioGeneration';

const api = vi.hoisted(() => ({ providers: vi.fn(), voices: vi.fn() }));
vi.mock('@/modules/ai/api/ai-connections.api', () => ({ listAiProviders: api.providers }));
vi.mock('../api/audio.api', () => ({ listProviderVoices: api.voices }));

describe('loadProviderVoices', () => {
  beforeEach(() => {
    api.providers.mockReset();
    api.voices.mockReset();
  });

  it('does not ask ElevenLabs for voices without a connected key', async () => {
    api.providers.mockResolvedValue([{ id: 'elevenlabs', connected: false, status: null }]);
    const error = await loadProviderVoices().catch((caught: unknown) => caught);
    expect(isAudioNotConnected(error)).toBe(true);
    expect(api.voices).not.toHaveBeenCalled();
  });

  it('lists the voices when the key is connected', async () => {
    api.providers.mockResolvedValue([{ id: 'elevenlabs', connected: true, status: 'OK' }]);
    api.voices.mockResolvedValue([{ id: 'v1', name: 'Ana' }]);
    await expect(loadProviderVoices()).resolves.toEqual([{ id: 'v1', name: 'Ana' }]);
  });

  it('still asks for the voices when the provider list cannot load', async () => {
    api.providers.mockRejectedValue(new Error('down'));
    api.voices.mockResolvedValue([]);
    await expect(loadProviderVoices()).resolves.toEqual([]);
  });
});
