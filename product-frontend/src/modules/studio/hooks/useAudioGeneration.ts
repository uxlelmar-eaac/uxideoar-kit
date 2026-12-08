'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/common/api/ApiError';
import type { Asset } from '@/modules/assets/api/assets.api';
import { listAiProviders } from '@/modules/ai/api/ai-connections.api';
import {
  cloneVoice,
  composeMusic,
  designVoice,
  listProviderVoices,
  narrateText,
  type MusicRequest,
  type ProviderVoice,
} from '../api/audio.api';

/** Same key as the library list, so a new clip shows up in every picker. */
const ASSET_LIST_KEY = ['assets', 'list'] as const;
const VOICES_KEY = ['studio-provider-voices'] as const;

/** 503 means the user has not connected an ElevenLabs key yet. */
export const isAudioNotConnected = (error: unknown): boolean =>
  error instanceof ApiError && error.statusCode === 503;

/**
 * The ElevenLabs voices, asking for them only when a valid key is connected:
 * without one the query fails as «not connected» with no 503 in the console.
 */
export const loadProviderVoices = async (): Promise<ProviderVoice[]> => {
  const providers = await listAiProviders().catch(() => null);
  const elevenlabs = providers?.find(provider => provider.id === 'elevenlabs');
  if (providers && (!elevenlabs?.connected || elevenlabs.status === 'INVALID')) {
    throw new ApiError({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Conecta tu clave de ElevenLabs en Conexiones de IA para usar sus voces.',
    });
  }
  return listProviderVoices();
};

export function useProviderVoices() {
  return useQuery<ProviderVoice[]>({
    queryKey: VOICES_KEY,
    queryFn: loadProviderVoices,
    staleTime: 5 * 60_000,
    retry: (count, error) => !isAudioNotConnected(error) && count < 1,
  });
}

function useStoresAsset<TInput>(run: (input: TInput) => Promise<Asset>) {
  const queryClient = useQueryClient();
  return useMutation<Asset, Error, TInput>({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ASSET_LIST_KEY }),
  });
}

export const useNarrateText = () =>
  useStoresAsset((input: { voiceId: string; text: string }) => narrateText(input.voiceId, input.text));

export const useComposeMusic = () => useStoresAsset((input: MusicRequest) => composeMusic(input));

/** Clone or design: both answer with the new voice id and refresh the voice list. */
export function useCreateVoice() {
  const queryClient = useQueryClient();
  return useMutation<
    { voiceId: string },
    Error,
    { kind: 'clone'; name: string; assetIds: number[]; consentConfirmed: true } | { kind: 'design'; name: string; description: string }
  >({
    mutationFn: input =>
      input.kind === 'clone'
        ? cloneVoice(input.name, input.assetIds, input.consentConfirmed)
        : designVoice(input.name, input.description),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VOICES_KEY }),
  });
}
