import { httpClient } from '@/common/api/HttpClient';

export type OverlayPlacement = 'corner-br' | 'corner-bl' | 'pip' | 'lower-third' | 'full';
export type OverlayStatus = 'pending' | 'applying' | 'applied' | 'failed' | 'removed';
export type Viseme = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'X';

export interface OverlaySegment {
  start: number;
  end: number;
  mode: 'talk' | 'shot';
  /** `shot`: the pose or the sequence; `talk`: an optional 3/4 angle. */
  shotSlots?: string[];
  secondsPerShot?: number;
}

export interface AvatarOverlay {
  id: string;
  renderJobId: string;
  avatarId: string | null;
  avatarName: string | null;
  placement: OverlayPlacement;
  scale: number;
  jitter: boolean;
  segments: OverlaySegment[];
  status: OverlayStatus;
  failureReason: string | null;
  hasOriginal: boolean;
  updatedAt: string;
}

export interface MouthTrack {
  fps: number;
  duration: number;
  source: 'rhubarb' | 'energy' | 'silent';
  visemes: Viseme[];
  peaks: number[];
}

export interface OverlayInput {
  avatarId: string;
  placement: OverlayPlacement;
  scale: number;
  jitter: boolean;
  segments: OverlaySegment[];
}

const base = (jobId: string): string => `/render-jobs/${jobId}/avatar-overlay`;

/** The layer of a finished video, or null when it never had one. */
export const getAvatarOverlay = async (jobId: string): Promise<AvatarOverlay | null> =>
  ((await httpClient.get(base(jobId))) as AvatarOverlay | '' | null) || null;
export const getMouthTrack = (jobId: string): Promise<MouthTrack> =>
  httpClient.get(`${base(jobId)}/track`);
export const applyAvatarOverlay = (jobId: string, input: OverlayInput): Promise<AvatarOverlay> =>
  httpClient.post(base(jobId), input);
export const removeAvatarOverlay = (jobId: string): Promise<AvatarOverlay | null> =>
  httpClient.delete(base(jobId));
export const overlayOriginalUrl = (jobId: string): string => `/backend${base(jobId)}/original`;
