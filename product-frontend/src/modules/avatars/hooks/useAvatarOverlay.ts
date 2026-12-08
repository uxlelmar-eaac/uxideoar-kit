import { useQuery } from '@tanstack/react-query';
import { getAvatarOverlay, getMouthTrack } from '../api/avatarOverlay.api';

export const overlayKeys = {
  one: (jobId: string) => ['avatar-overlay', jobId] as const,
  track: (jobId: string) => ['avatar-overlay', 'track', jobId] as const,
};

const WORKING = new Set(['applying', 'pending']);

/** The layer of a finished video; polls while FFmpeg composes it. */
export const useAvatarOverlay = (jobId: string) =>
  useQuery({
    queryKey: overlayKeys.one(jobId),
    queryFn: () => getAvatarOverlay(jobId),
    retry: false,
    refetchInterval: query => (WORKING.has(query.state.data?.status ?? '') ? 2000 : false),
  });

/** Mouth track and waveform of the narration (computed once per base video). */
export const useMouthTrack = (jobId: string) =>
  useQuery({
    queryKey: overlayKeys.track(jobId),
    queryFn: () => getMouthTrack(jobId),
    retry: false,
    staleTime: Infinity,
  });
