'use client';

import { narrationVoiceLabel, narrationVoiceOptions } from '../lib/voiceOptions';
import { useVoiceLibrary } from './useVoiceLibrary';

/**
 * Options and labels for a voice picker: the catalog plus the user's saved voices. When the
 * library cannot load, the catalog alone still works.
 */
export function useNarrationVoices(current?: string | null) {
  const library = useVoiceLibrary();
  const profiles = Array.isArray(library.data) ? library.data : [];
  return {
    options: narrationVoiceOptions(profiles, current),
    labelOf: (id: string | null | undefined) => narrationVoiceLabel(id, profiles),
    profiles,
  };
}
