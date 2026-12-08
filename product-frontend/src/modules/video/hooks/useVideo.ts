'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { isRenderJobClosed, type RenderJob } from '@/modules/studio/api/render-jobs.api';
import {
  addVideoCut,
  createBrandKit,
  deleteBrandKit,
  deleteVideo,
  deleteVideoCut,
  generateVideoCover,
  generateVideoPublish,
  getVideo,
  getVideoSceneClips,
  getVideoTimeline,
  importProjectVideo,
  listBrandKits,
  listLooseRenders,
  listVideoRenders,
  listVideos,
  prefetchVideoSceneClips,
  proposeVideoCuts,
  renderVideo,
  renderVideoCut,
  updateBrandKit,
  updateVideo,
  updateVideoCut,
  type BrandKitInput,
  type PublishPlatform,
  type VideoCutInput,
  type VideoDetail,
  type VideoPatch,
} from '../api/videos.api';
import { createVideoFromSelection, type VideoStartSelection } from '../lib/videoStartSelection';

/**
 * How often an open render is re-read to move its progress bar. The backend
 * allows 60 requests a minute per IP, so only one query per screen polls.
 */
const RENDERING_POLL_MS = 3_000;
/** Same keys as the library, so a generated cover shows up in every picker. */
const ASSET_KEYS = [['assets', 'list'], ['studio-library', 'assets']] as const;

export const videoKeys = {
  all: ['videos'] as const,
  list: (projectId?: string) => [...videoKeys.all, 'list', projectId ?? 'all'] as const,
  detail: (id: string) => [...videoKeys.all, 'detail', id] as const,
  timeline: (id: string) => [...videoKeys.all, 'timeline', id] as const,
  sceneClips: (id: string) => [...videoKeys.all, 'scene-clips', id] as const,
  renders: (id: string) => [...videoKeys.all, 'renders', id] as const,
  loose: (cursor: string | null) => [...videoKeys.all, 'loose', cursor ?? ''] as const,
  brandKits: ['brand-kits'] as const,
};

const hasOpenRender = (jobs: readonly RenderJob[] | undefined) =>
  Boolean(jobs?.some((job) => !isRenderJobClosed(job.status)));

/** Project pages show the video section and the render state. */
function invalidateVideoProjects(queryClient: QueryClient): void {
  for (const queryKey of [['studio'], ['studio-projects'], ['studio-library'], ['render-jobs']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useVideoList(projectId?: string, enabled = true) {
  return useQuery({
    queryKey: videoKeys.list(projectId),
    queryFn: () => listVideos(projectId),
    staleTime: 10_000,
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((video) => video.status === 'rendering') ? RENDERING_POLL_MS * 2 : false,
  });
}

/** Does not poll: `useVideoRenders` refreshes it when the open render closes. */
export function useVideoDetail(id: string | null) {
  return useQuery({
    queryKey: videoKeys.detail(id ?? ''),
    queryFn: () => getVideo(id!),
    enabled: Boolean(id),
  });
}

export function useVideoTimeline(id: string, enabled = true) {
  return useQuery({ queryKey: videoKeys.timeline(id), queryFn: () => getVideoTimeline(id), enabled, staleTime: 15_000 });
}

/** AI clip per scene, the connected clip providers and the clip limit. Refreshed when a render closes. */
export function useVideoSceneClips(id: string, enabled = true) {
  return useQuery({
    queryKey: videoKeys.sceneClips(id),
    queryFn: () => getVideoSceneClips(id),
    enabled,
    staleTime: 15_000,
    refetchInterval: (query) => (query.state.data?.prefetching ? 5_000 : false),
  });
}

/** Starts drawing the scene clips ahead of the render; the clips query polls while it runs. */
export function usePrefetchSceneClips(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => prefetchVideoSceneClips(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: videoKeys.sceneClips(id) }),
  });
}

/** Every render of the video, cuts included; polls while one is open. */
export function useVideoRenders(id: string, enabled = true) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: videoKeys.renders(id),
    queryFn: async () => {
      const jobs = await listVideoRenders(id);
      const previous = queryClient.getQueryData<RenderJob[]>(videoKeys.renders(id));
      // A render that just closed changes the video status, cover and links.
      if (hasOpenRender(previous) && !hasOpenRender(jobs)) {
        void queryClient.invalidateQueries({ queryKey: videoKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: videoKeys.list() });
        void queryClient.invalidateQueries({ queryKey: videoKeys.sceneClips(id) });
      }
      return jobs;
    },
    enabled,
    refetchInterval: (query) => (hasOpenRender(query.state.data) ? RENDERING_POLL_MS : false),
  });
}

export function useLooseRenders(cursor: string | null, enabled = true) {
  return useQuery({ queryKey: videoKeys.loose(cursor), queryFn: () => listLooseRenders(cursor), enabled });
}

export function useBrandKits(enabled = true) {
  return useQuery({ queryKey: videoKeys.brandKits, queryFn: listBrandKits, enabled, staleTime: 30_000 });
}

function storeVideo(queryClient: QueryClient, video: VideoDetail): void {
  queryClient.setQueryData(videoKeys.detail(video.id), video);
  void queryClient.invalidateQueries({ queryKey: [...videoKeys.all, 'list'] });
}

export function useCreateVideo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (selection: VideoStartSelection) => createVideoFromSelection(selection),
    onSuccess: (video) => {
      storeVideo(queryClient, video);
      if (video.project) invalidateVideoProjects(queryClient);
    },
  });
}

export function useImportProjectVideo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => importProjectVideo(projectId),
    onSuccess: (video) => {
      storeVideo(queryClient, video);
      void queryClient.invalidateQueries({ queryKey: [...videoKeys.all, 'loose'] });
    },
  });
}

/** Every change made from the workshop; each answer is the whole video, stored as is. */
export function useVideoActions(id: string) {
  const queryClient = useQueryClient();
  const store = (video: VideoDetail) => storeVideo(queryClient, video);
  const afterRender = () => {
    void queryClient.invalidateQueries({ queryKey: videoKeys.renders(id) });
    void queryClient.invalidateQueries({ queryKey: videoKeys.detail(id) });
    void queryClient.invalidateQueries({ queryKey: [...videoKeys.all, 'list'] });
    invalidateVideoProjects(queryClient);
  };
  const touchesTimeline = (patch: VideoPatch) =>
    patch.projectId !== undefined || patch.scriptId !== undefined || patch.audioTrackId !== undefined;

  return {
    update: useMutation({
      mutationFn: (patch: VideoPatch) => updateVideo(id, patch),
      onSuccess: (video, patch) => {
        store(video);
        if (touchesTimeline(patch)) void queryClient.invalidateQueries({ queryKey: videoKeys.timeline(id) });
      },
    }),
    render: useMutation({ mutationFn: (formats?: string[]) => renderVideo(id, formats), onSuccess: afterRender }),
    renderCut: useMutation({ mutationFn: (cutId: string) => renderVideoCut(id, cutId), onSuccess: afterRender }),
    addCut: useMutation({ mutationFn: (input: VideoCutInput) => addVideoCut(id, input), onSuccess: store }),
    updateCut: useMutation({
      mutationFn: ({ cutId, input }: { cutId: string; input: VideoCutInput }) => updateVideoCut(id, cutId, input),
      onSuccess: store,
    }),
    deleteCut: useMutation({ mutationFn: (cutId: string) => deleteVideoCut(id, cutId), onSuccess: store }),
    proposeCuts: useMutation({ mutationFn: () => proposeVideoCuts(id), onSuccess: store }),
    generateCover: useMutation({
      mutationFn: (prompt?: string) => generateVideoCover(id, prompt),
      onSuccess: (video) => {
        store(video);
        for (const queryKey of ASSET_KEYS) void queryClient.invalidateQueries({ queryKey });
      },
    }),
    generatePublish: useMutation({
      mutationFn: (platform: PublishPlatform) => generateVideoPublish(id, platform),
      onSuccess: store,
    }),
    remove: useMutation({
      mutationFn: () => deleteVideo(id),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: videoKeys.detail(id) });
        void queryClient.invalidateQueries({ queryKey: [...videoKeys.all, 'list'] });
        invalidateVideoProjects(queryClient);
      },
    }),
  };
}

export function useBrandKitActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: videoKeys.brandKits });
  return {
    create: useMutation({ mutationFn: (input: BrandKitInput) => createBrandKit(input), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: BrandKitInput }) => updateBrandKit(id, input),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteBrandKit(id),
      onSuccess: () => {
        void refresh();
        void queryClient.invalidateQueries({ queryKey: videoKeys.all });
      },
    }),
  };
}
