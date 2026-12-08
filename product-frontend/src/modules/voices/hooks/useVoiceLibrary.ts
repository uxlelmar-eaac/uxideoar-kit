'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cloneVoice,
  createVoicePreset,
  deleteVoiceProfile,
  getVoiceEngine,
  listVoiceLibrary,
  updateVoiceProfile,
  type VoiceAdjustments,
  type VoiceCloneInput,
  type VoiceEngineStatus,
  type VoicePresetInput,
  type VoiceProfile,
} from '../api/voice-library.api';

export const voiceLibraryKeys = {
  list: ['voice-library', 'list'] as const,
  engine: ['voice-library', 'engine'] as const,
};

/** The user's saved voices; also feeds every voice picker of the app. */
export function useVoiceLibrary(enabled = true) {
  return useQuery<VoiceProfile[], Error>({
    queryKey: voiceLibraryKeys.list,
    queryFn: listVoiceLibrary,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Whether the local cloning engine is configured and answering. */
export function useVoiceEngine() {
  return useQuery<VoiceEngineStatus, Error>({
    queryKey: voiceLibraryKeys.engine,
    queryFn: getVoiceEngine,
    staleTime: 15_000,
    retry: false,
  });
}

function useRefreshLibrary() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: voiceLibraryKeys.list });
}

export function useVoiceLibraryActions() {
  const refresh = useRefreshLibrary();
  const create = useMutation<VoiceProfile, Error, VoicePresetInput>({
    mutationFn: createVoicePreset,
    onSuccess: () => refresh(),
  });
  const clone = useMutation<VoiceProfile, Error, VoiceCloneInput>({
    mutationFn: cloneVoice,
    onSuccess: () => refresh(),
  });
  const update = useMutation<
    VoiceProfile,
    Error,
    { id: string; patch: Partial<VoiceAdjustments> & { name?: string } }
  >({
    mutationFn: ({ id, patch }) => updateVoiceProfile(id, patch),
    onSuccess: () => refresh(),
  });
  const remove = useMutation<void, Error, string>({
    mutationFn: deleteVoiceProfile,
    onSuccess: () => refresh(),
  });
  return { create, clone, update, remove };
}
