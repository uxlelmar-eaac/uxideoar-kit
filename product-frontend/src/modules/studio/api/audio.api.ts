import { httpClient } from '@/common/api/HttpClient';
import type { Asset } from '@/modules/assets/api/assets.api';

/** A voice from the user's ElevenLabs account (catalog, cloned or designed). */
export interface ProviderVoice {
  id: string;
  name: string;
  category: string;
  previewUrl: string | null;
}

export interface MusicRequest {
  prompt: string;
  seconds: number;
  instrumental: boolean;
}

export const MUSIC_MIN_SECONDS = 10;
export const MUSIC_MAX_SECONDS = 120;
export const VOICE_DESCRIPTION_MIN_CHARS = 20;
export const CLONE_MAX_SAMPLES = 5;

export const listProviderVoices = (): Promise<ProviderVoice[]> =>
  httpClient.get<ProviderVoice[]>('/ai/audio/voices');

/** Narrates the text and stores the MP3 in the library, ready as `narrationAssetId`. */
export const narrateText = (voiceId: string, text: string): Promise<Asset> =>
  httpClient.post<Asset>('/ai/audio/narration', { voiceId, text });

export const composeMusic = (request: MusicRequest): Promise<Asset> =>
  httpClient.post<Asset>('/ai/audio/music', request);

/**
 * Clones a voice from audio clips already in the user's library. The API
 * refuses it unless the user confirmed the speaker's permission.
 */
export const cloneVoice = (name: string, assetIds: number[], consentConfirmed: true): Promise<{ voiceId: string }> =>
  httpClient.post<{ voiceId: string }>('/ai/audio/voices/clone', { name, assetIds, consentConfirmed });

export const designVoice = (name: string, description: string): Promise<{ voiceId: string }> =>
  httpClient.post<{ voiceId: string }>('/ai/audio/voices/design', { name, description });
