'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  addEffect,
  chooseTake,
  composeTrackMusic,
  createAudioTrack,
  deleteAudioTrack,
  deleteEffect,
  deleteTake,
  generateAllTakes,
  generateEffect,
  generateTake,
  getAudioTrack,
  linkAudioTrackToProject,
  listAudioTracks,
  listAudioVersions,
  mixAudioTrack,
  proposeMusic,
  restoreAudioVersion,
  saveAudioVersion,
  suggestEffects,
  syncAudioTrackScript,
  updateAudioTrack,
  updateEffect,
  type AudioCueInput,
  type AudioTrackDetail,
  type AudioTrackPatch,
} from '../api/audio-tracks.api';

/** How often an open track is re-read while it narrates, to show each step. */
const GENERATING_POLL_MS = 1_500;
/** Same key as the library list, so new takes, music and stems show up in every picker. */
const ASSET_LIST_KEY = ['assets', 'list'] as const;
const STUDIO_ASSETS_KEY = ['studio-library', 'assets'] as const;

export const audioTrackKeys = {
  all: ['audio-tracks'] as const,
  list: () => [...audioTrackKeys.all, 'list'] as const,
  detail: (id: string) => [...audioTrackKeys.all, 'detail', id] as const,
  generate: (id: string) => [...audioTrackKeys.all, 'generate', id] as const,
  versions: (id: string) => [...audioTrackKeys.all, 'versions', id] as const,
};

/** A link changes the project's `audioTrackId`. */
export function invalidateAudioTrackProjects(queryClient: QueryClient): void {
  for (const queryKey of [['studio'], ['studio-projects'], ['studio-library']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useAudioTrackList(enabled = true) {
  return useQuery({ queryKey: audioTrackKeys.list(), queryFn: listAudioTracks, staleTime: 10_000, enabled });
}

export function useAudioTrackDetail(id: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: audioTrackKeys.detail(id ?? ''),
    queryFn: () => getAudioTrack(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === 'GENERATING' ||
      queryClient.isMutating({ mutationKey: audioTrackKeys.generate(id ?? '') }) > 0
        ? GENERATING_POLL_MS
        : false,
  });
}

export function useAudioVersions(id: string, enabled: boolean) {
  return useQuery({ queryKey: audioTrackKeys.versions(id), queryFn: () => listAudioVersions(id), enabled });
}

export function useCreateAudioTrack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof createAudioTrack>[0]) => createAudioTrack(input),
    onSuccess: (track) => {
      queryClient.setQueryData(audioTrackKeys.detail(track.id), track);
      void queryClient.invalidateQueries({ queryKey: audioTrackKeys.list() });
      if (track.projects.length > 0) invalidateAudioTrackProjects(queryClient);
    },
  });
}

export function useLinkAudioTrack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ trackId, projectId }: { trackId: string; projectId: string }) =>
      linkAudioTrackToProject(trackId, projectId),
    onSuccess: (track) => {
      queryClient.setQueryData(audioTrackKeys.detail(track.id), track);
      void queryClient.invalidateQueries({ queryKey: audioTrackKeys.list() });
      invalidateAudioTrackProjects(queryClient);
    },
  });
}

function storeTrack(queryClient: QueryClient, track: AudioTrackDetail, withAssets: boolean): void {
  queryClient.setQueryData(audioTrackKeys.detail(track.id), track);
  void queryClient.invalidateQueries({ queryKey: audioTrackKeys.list() });
  if (!withAssets) return;
  void queryClient.invalidateQueries({ queryKey: ASSET_LIST_KEY });
  void queryClient.invalidateQueries({ queryKey: STUDIO_ASSETS_KEY });
}

/** A workshop call answered with the whole track; `withAssets` when it added files to the library. */
function useTrackMutation<TInput = void>(run: (input: TInput) => Promise<AudioTrackDetail>, withAssets = false) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: (track) => storeTrack(queryClient, track, withAssets) });
}

/** Every change made from the workshop; each answer is the whole track, stored as is. */
export function useAudioTrackActions(id: string) {
  const queryClient = useQueryClient();
  const store = (track: AudioTrackDetail) => storeTrack(queryClient, track, false);
  const storeWithAssets = (track: AudioTrackDetail) => storeTrack(queryClient, track, true);
  const refreshVersions = () => queryClient.invalidateQueries({ queryKey: audioTrackKeys.versions(id) });

  return {
    update: useTrackMutation((patch: AudioTrackPatch) => updateAudioTrack(id, patch)),
    syncScript: useTrackMutation(() => syncAudioTrackScript(id)),
    generateTake: useTrackMutation((blockId: string) => generateTake(id, blockId), true),
    chooseTake: useTrackMutation((takeId: string) => chooseTake(id, takeId)),
    deleteTake: useTrackMutation((takeId: string) => deleteTake(id, takeId), true),
    generateAll: useMutation({
      mutationKey: audioTrackKeys.generate(id),
      mutationFn: () => generateAllTakes(id),
      onMutate: () =>
        queryClient.setQueryData<AudioTrackDetail>(audioTrackKeys.detail(id), (current) =>
          current ? { ...current, status: 'GENERATING', lastError: null, progress: [] } : current,
        ),
      onSuccess: (result) => {
        storeWithAssets(result);
        void refreshVersions();
      },
      onError: () => queryClient.invalidateQueries({ queryKey: audioTrackKeys.detail(id) }),
    }),
    mix: useTrackMutation(() => mixAudioTrack(id), true),
    proposeMusic: useTrackMutation(() => proposeMusic(id)),
    composeMusic: useTrackMutation(() => composeTrackMusic(id), true),
    suggestEffects: useTrackMutation(() => suggestEffects(id)),
    addEffect: useTrackMutation((input: AudioCueInput) => addEffect(id, input)),
    updateEffect: useTrackMutation(({ cueId, input }: { cueId: string; input: AudioCueInput }) =>
      updateEffect(id, cueId, input),
    ),
    deleteEffect: useTrackMutation((cueId: string) => deleteEffect(id, cueId)),
    generateEffect: useTrackMutation((cueId: string) => generateEffect(id, cueId), true),
    saveVersion: useMutation({
      mutationFn: (label?: string) => saveAudioVersion(id, label),
      onSuccess: (versions) => queryClient.setQueryData(audioTrackKeys.versions(id), versions),
    }),
    restore: useMutation({
      mutationFn: (versionId: string) => restoreAudioVersion(id, versionId),
      onSuccess: (result) => {
        store(result);
        void refreshVersions();
      },
    }),
    link: useMutation({
      mutationFn: (projectId: string) => linkAudioTrackToProject(id, projectId),
      onSuccess: (result) => {
        store(result);
        invalidateAudioTrackProjects(queryClient);
      },
    }),
    remove: useMutation({
      mutationFn: () => deleteAudioTrack(id),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: audioTrackKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: audioTrackKeys.list() });
        invalidateAudioTrackProjects(queryClient);
      },
    }),
  };
}
