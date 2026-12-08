'use client';

import { useQuery } from '@tanstack/react-query';
import { getProjectArtifactOrNull } from '../api/studio-projects.api';

/** Loads a studio project artifact text by readyKey when enabled; null when not written yet. */
export function useProjectArtifact(
  projectId: string | null | undefined,
  readyKey: string | null | undefined,
) {
  return useQuery({
    queryKey: ['studio', 'artifact', projectId, readyKey],
    queryFn: () => getProjectArtifactOrNull(projectId!, readyKey!),
    enabled: Boolean(projectId && readyKey),
    staleTime: 5_000,
  });
}
