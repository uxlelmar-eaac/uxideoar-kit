'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/common/api/ApiError';
import {
  createSubtitleStyle,
  deleteSubtitleFont,
  duplicateSubtitleStyle,
  getEmphasis,
  getKitSubtitleStyle,
  getSubtitleStyle,
  getVideoSubtitles,
  listSubtitleFonts,
  listSubtitleStyles,
  listSubtitleVideos,
  markEmphasis,
  putVideoSubtitles,
  reapplySubtitleStyle,
  reapplyVideoSubtitles,
  resetSubtitleStyle,
  setKitSubtitleStyle,
  subtitleStyleUsage,
  type EmphasisMarks,
  type SubtitleStyleChanges,
  type VideoSubtitlesChanges,
  updateSubtitleStyle,
  uploadSubtitleFont,
} from '../api/subtitles.api';

export const subtitleKeys = {
  all: ['subtitles'] as const,
  styles: (archived: boolean) => ['subtitles', 'styles', archived] as const,
  style: (id: string) => ['subtitles', 'style', id] as const,
  usage: (id: string) => ['subtitles', 'usage', id] as const,
  fonts: ['subtitles', 'fonts'] as const,
  videos: ['subtitles', 'videos'] as const,
  video: (id: string) => ['subtitles', 'video', id] as const,
  emphasis: (renderJobId: string) => ['subtitles', 'emphasis', renderJobId] as const,
  kit: (kitId: string) => ['subtitles', 'kit', kitId] as const,
};

/** Shown while the backend migration `subtitle_styles` is not applied (503). */
export const MIGRATION_PENDING =
  'Los estilos de subtítulos estarán disponibles cuando se aplique la migración de la base de datos.';

export const isMigrationPending = (error: unknown): boolean =>
  error instanceof ApiError && error.statusCode === 503;

export const useSubtitleStyles = (archived = false) =>
  useQuery({
    queryKey: subtitleKeys.styles(archived),
    queryFn: () => listSubtitleStyles(archived),
    retry: false,
  });

export const useSubtitleStyle = (id: string) =>
  useQuery({ queryKey: subtitleKeys.style(id), queryFn: () => getSubtitleStyle(id), retry: false });

export const useSubtitleStyleUsage = (id: string) =>
  useQuery({
    queryKey: subtitleKeys.usage(id),
    queryFn: () => subtitleStyleUsage(id),
    retry: false,
  });

export const useSubtitleFonts = () =>
  useQuery({
    queryKey: subtitleKeys.fonts,
    queryFn: listSubtitleFonts,
    retry: false,
    staleTime: 60_000,
  });

export const useSubtitleVideos = () =>
  useQuery({ queryKey: subtitleKeys.videos, queryFn: listSubtitleVideos, retry: false });

export const useVideoSubtitles = (videoId: string) =>
  useQuery({
    queryKey: subtitleKeys.video(videoId),
    queryFn: () => getVideoSubtitles(videoId),
    retry: false,
    refetchInterval: query => (query.state.data?.reapplying ? 3000 : false),
  });

export const useEmphasis = (videoId: string, renderJobId: string | null) =>
  useQuery({
    queryKey: subtitleKeys.emphasis(renderJobId ?? 'none'),
    queryFn: () => getEmphasis(videoId, renderJobId!),
    enabled: Boolean(renderJobId),
    retry: false,
  });

export const useKitSubtitleStyle = (kitId: string | null) =>
  useQuery({
    queryKey: subtitleKeys.kit(kitId ?? 'none'),
    queryFn: () => getKitSubtitleStyle(kitId!),
    enabled: Boolean(kitId),
    retry: false,
  });

/** Every mutation of the section; each refreshes what it changes. */
export function useSubtitleActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: subtitleKeys.all });
  return {
    create: useMutation({
      mutationFn: (input: SubtitleStyleChanges) => createSubtitleStyle(input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, changes }: { id: string; changes: SubtitleStyleChanges }) =>
        updateSubtitleStyle(id, changes),
      onSuccess: refresh,
    }),
    duplicate: useMutation({ mutationFn: duplicateSubtitleStyle, onSuccess: refresh }),
    reset: useMutation({ mutationFn: resetSubtitleStyle, onSuccess: refresh }),
    reapplyStyle: useMutation({ mutationFn: reapplySubtitleStyle, onSuccess: refresh }),
    setKitStyle: useMutation({
      mutationFn: ({ kitId, styleId }: { kitId: string; styleId: string | null }) =>
        setKitSubtitleStyle(kitId, styleId),
      onSuccess: refresh,
    }),
    uploadFont: useMutation({
      mutationFn: ({ file, rightsAck }: { file: File; rightsAck: boolean }) =>
        uploadSubtitleFont(file, rightsAck),
      onSuccess: refresh,
    }),
    deleteFont: useMutation({ mutationFn: deleteSubtitleFont, onSuccess: refresh }),
    putVideo: useMutation({
      mutationFn: ({ videoId, changes }: { videoId: string; changes: VideoSubtitlesChanges }) =>
        putVideoSubtitles(videoId, changes),
      onSuccess: view => queryClient.setQueryData(subtitleKeys.video(view.videoId), view),
    }),
    reapplyVideo: useMutation({
      mutationFn: reapplyVideoSubtitles,
      onSuccess: (_, videoId) =>
        queryClient.invalidateQueries({ queryKey: subtitleKeys.video(videoId) }),
    }),
    emphasis: useMutation({
      mutationFn: ({
        videoId,
        renderJobId,
        marks,
      }: {
        videoId: string;
        renderJobId: string;
        marks?: EmphasisMarks;
      }) => markEmphasis(videoId, renderJobId, marks),
      onSuccess: state => queryClient.setQueryData(subtitleKeys.emphasis(state.renderJobId), state),
    }),
  };
}
