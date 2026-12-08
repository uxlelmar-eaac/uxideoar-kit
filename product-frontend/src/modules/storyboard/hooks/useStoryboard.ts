'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { IllustrateMode } from '@/modules/studio/api/studio-projects.api';
import {
  createStoryboard,
  createVideoFromStoryboard,
  deleteStoryboard,
  getStoryboard,
  illustrateStoryboard,
  linkStoryboardToProject,
  listStoryboards,
  listStoryboardVersions,
  restoreStoryboardVersion,
  saveStoryboardVersion,
  syncStoryboardScript,
  updateStoryboard,
  type StoryboardDetail,
  type StoryboardPatch,
} from '../api/storyboards.api';

/** Same keys as the library list, so new stills show up in every picker. */
const ASSET_KEYS = [['assets'], ['studio-library', 'assets']] as const;

export const storyboardKeys = {
  all: ['storyboards'] as const,
  list: () => [...storyboardKeys.all, 'list'] as const,
  detail: (id: string) => [...storyboardKeys.all, 'detail', id] as const,
  versions: (id: string) => [...storyboardKeys.all, 'versions', id] as const,
};

/** A link or a save rewrites the project's `scenes.json` and its `storyboardId`. */
export function invalidateStoryboardProjects(queryClient: QueryClient): void {
  for (const queryKey of [['studio'], ['studio-projects'], ['studio-library']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useStoryboardList(enabled = true) {
  return useQuery({ queryKey: storyboardKeys.list(), queryFn: listStoryboards, staleTime: 10_000, enabled });
}

export function useStoryboardDetail(id: string | null) {
  return useQuery({
    queryKey: storyboardKeys.detail(id ?? ''),
    queryFn: () => getStoryboard(id!),
    enabled: Boolean(id),
  });
}

export function useStoryboardVersions(id: string, enabled: boolean) {
  return useQuery({ queryKey: storyboardKeys.versions(id), queryFn: () => listStoryboardVersions(id), enabled });
}

function store(queryClient: QueryClient, storyboard: StoryboardDetail): void {
  queryClient.setQueryData(storyboardKeys.detail(storyboard.id), storyboard);
  void queryClient.invalidateQueries({ queryKey: storyboardKeys.list() });
  if (storyboard.projects.length > 0) invalidateStoryboardProjects(queryClient);
}

export function useCreateStoryboard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof createStoryboard>[0]) => createStoryboard(input),
    onSuccess: storyboard => store(queryClient, storyboard),
  });
}

export function useLinkStoryboard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storyboardId, projectId }: { storyboardId: string; projectId: string }) =>
      linkStoryboardToProject(storyboardId, projectId),
    onSuccess: storyboard => {
      store(queryClient, storyboard);
      invalidateStoryboardProjects(queryClient);
    },
  });
}

/** Every change made from the workshop; each answer is the whole storyboard, stored as is. */
export function useStoryboardActions(id: string) {
  const queryClient = useQueryClient();
  const refreshVersions = () => queryClient.invalidateQueries({ queryKey: storyboardKeys.versions(id) });
  const keep = (storyboard: StoryboardDetail) => store(queryClient, storyboard);

  return {
    update: useMutation({ mutationFn: (patch: StoryboardPatch) => updateStoryboard(id, patch), onSuccess: keep }),
    syncScript: useMutation({
      mutationFn: () => syncStoryboardScript(id),
      onSuccess: storyboard => {
        keep(storyboard);
        void refreshVersions();
      },
    }),
    illustrate: useMutation({
      mutationFn: (mode: IllustrateMode) => illustrateStoryboard(id, mode),
      onSuccess: result => {
        keep(result.storyboard);
        void refreshVersions();
        for (const queryKey of ASSET_KEYS) void queryClient.invalidateQueries({ queryKey: [...queryKey] });
      },
    }),
    saveVersion: useMutation({
      mutationFn: (label?: string) => saveStoryboardVersion(id, label),
      onSuccess: versions => queryClient.setQueryData(storyboardKeys.versions(id), versions),
    }),
    restore: useMutation({
      mutationFn: (versionId: string) => restoreStoryboardVersion(id, versionId),
      onSuccess: storyboard => {
        keep(storyboard);
        void refreshVersions();
      },
    }),
    link: useMutation({
      mutationFn: (projectId: string) => linkStoryboardToProject(id, projectId),
      onSuccess: storyboard => {
        keep(storyboard);
        invalidateStoryboardProjects(queryClient);
      },
    }),
    createVideo: useMutation({
      mutationFn: () => createVideoFromStoryboard(id),
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: storyboardKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: storyboardKeys.list() });
        void queryClient.invalidateQueries({ queryKey: ['videos'] });
        invalidateStoryboardProjects(queryClient);
      },
    }),
    remove: useMutation({
      mutationFn: () => deleteStoryboard(id),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: storyboardKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: storyboardKeys.list() });
        invalidateStoryboardProjects(queryClient);
      },
    }),
  };
}
