'use client';

import { useQuery } from '@tanstack/react-query';
import { listAssets, type Asset } from '@/modules/assets/api/assets.api';
import { loadStudioLibrary, type StudioLibraryEntry } from '../lib/studioLibrary';
import type { StudioSectionId } from '../lib/studioSections';

/** One section of every recent project (research, script, voice, scenes or video). */
export function useStudioLibrary(sectionId: StudioSectionId) {
  return useQuery<StudioLibraryEntry[], Error>({
    queryKey: ['studio-library', sectionId],
    queryFn: () => loadStudioLibrary(sectionId),
    staleTime: 30_000,
  });
}

/** The user's uploaded and generated files; the voice and scenes pages use audios and stills. */
export function useStudioAssets(enabled: boolean) {
  return useQuery<Asset[], Error>({
    queryKey: ['studio-library', 'assets'],
    queryFn: listAssets,
    enabled,
    staleTime: 30_000,
  });
}
