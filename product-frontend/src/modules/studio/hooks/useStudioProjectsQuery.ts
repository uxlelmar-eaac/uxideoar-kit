'use client';

import { useQuery } from '@tanstack/react-query';
import {
  listArchivedStudioProjects,
  listStudioProjects,
  type StudioProject,
} from '../api/studio-projects.api';

export const studioProjectsQueryKey = ['studio-projects'] as const;
/** Lives under `studioProjectsQueryKey`, so invalidating that key refreshes both lists. */
export const archivedStudioProjectsQueryKey = ['studio-projects', 'archived'] as const;

/** Owner's non-archived studio projects (newest updated first). */
export function useStudioProjectsQuery() {
  return useQuery<StudioProject[], Error>({
    queryKey: studioProjectsQueryKey,
    queryFn: () => listStudioProjects(),
  });
}

/** Owner's archived studio projects, loaded only when the archived view is open. */
export function useArchivedStudioProjectsQuery(enabled: boolean) {
  return useQuery<StudioProject[], Error>({
    queryKey: archivedStudioProjectsQueryKey,
    queryFn: () => listArchivedStudioProjects(),
    enabled,
  });
}
