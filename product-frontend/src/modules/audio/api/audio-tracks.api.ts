import { httpClient } from '@/common/api/HttpClient';
import type { ProgressStep } from '@/modules/research/api/research.api';
import type { ScriptBlockKind } from '@/modules/script/api/scripts.api';

export type AudioTrackStatus = 'DRAFT' | 'GENERATING' | 'READY' | 'FAILED';
export type AudioEngine = 'edge' | 'elevenlabs';
export type AudioVersionOrigin = 'manual' | 'generate' | 'restore';

export interface TrackBlock {
  id: string;
  kind: ScriptBlockKind;
  /** What the narrator reads, with `[pausa 1s]` and `*énfasis*` marks. */
  text: string;
  sourceText: string;
}

export interface VoiceSettings {
  speed: number;
  stability: number;
  similarity: number;
  style: number;
  pitchHz: number;
}

export interface AudioMix {
  voiceGain: number;
  musicGain: number;
  sfxGain: number;
  ducking: boolean;
  fadeInMs: number;
  fadeOutMs: number;
  gapMs: number;
}

export interface MusicSection {
  id: string;
  blockId: string | null;
  label: string;
  style: string;
  durationMs: number;
}

export interface MusicPlan {
  prompt: string;
  instrumental: boolean;
  sections: MusicSection[];
}

export interface AudioTake {
  id: string;
  blockId: string;
  text: string;
  engine: string;
  voiceId: string;
  assetId: number;
  url: string;
  durationMs: number;
  chosen: boolean;
  /** The block text changed after this take was recorded. */
  outdated: boolean;
  createdAt: string;
}

export interface AudioCue {
  id: string;
  blockId: string | null;
  offsetMs: number;
  durationMs: number | null;
  prompt: string;
  assetId: number | null;
  url: string | null;
  gain: number;
}

export interface TimelineEntry {
  blockId: string;
  startMs: number;
  durationMs: number;
  takeId: string | null;
}

export interface CaptionWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface AudioTrackSummary {
  id: string;
  title: string;
  status: AudioTrackStatus;
  engine: AudioEngine;
  script: { id: string; title: string } | null;
  blockCount: number;
  narratedCount: number;
  lengthMs: number;
  hasMusic: boolean;
  effectCount: number;
  projectCount: number;
  previewUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AudioTrackDetail extends AudioTrackSummary {
  blocks: TrackBlock[];
  voiceId: string | null;
  voiceSettings: VoiceSettings;
  mix: AudioMix;
  musicPlan: MusicPlan;
  musicAsset: { id: number; url: string } | null;
  takes: AudioTake[];
  cues: AudioCue[];
  timeline: TimelineEntry[];
  scriptChanged: boolean;
  staleBlockIds: string[];
  voiceUrl: string | null;
  bedUrl: string | null;
  captions: CaptionWord[];
  progress: ProgressStep[];
  lastError: string | null;
  projects: Array<{ id: string; title: string }>;
}

export interface AudioTrackPatch {
  title?: string;
  engine?: AudioEngine;
  voiceId?: string | null;
  voiceSettings?: VoiceSettings;
  mix?: AudioMix;
  musicPlan?: MusicPlan;
  musicAssetId?: number | null;
  blocks?: TrackBlock[];
}

export interface AudioCueInput {
  blockId?: string | null;
  prompt?: string;
  offsetMs?: number;
  durationMs?: number | null;
  gain?: number;
}

export interface AudioVersion {
  id: string;
  label: string;
  origin: AudioVersionOrigin;
  blockCount: number;
  effectCount: number;
  hasMusic: boolean;
  createdAt: string;
}

/** Narrating every block and mixing, or composing music, can take minutes. */
const SLOW_TIMEOUT_MS = 600_000;
const MEDIUM_TIMEOUT_MS = 180_000;

const base = (id: string) => `/audio-tracks/${encodeURIComponent(id)}`;

/** A take or a full generation still running on the server; asked again with its ticket. */
interface RunPending {
  status: 'pending';
  ticket: string;
  retryAfterMs: number;
}

const isPending = (value: unknown): value is RunPending =>
  typeof value === 'object' && value !== null && (value as { status?: unknown }).status === 'pending' &&
  typeof (value as { ticket?: unknown }).ticket === 'string';

/** A local clone on a CPU may take many minutes for a whole track; past this the run gives up. */
const RUN_DEADLINE_MS = 60 * 60_000;
/** Each poll waits up to ~20 s on the server before answering. */
const RUN_POLL_TIMEOUT_MS = 60_000;

/**
 * Follows a run that answered 202 until the track comes back. The server keeps the work going
 * even when the web proxy cuts the first request, so a slow clone no longer fails the take.
 */
export async function settleRun(id: string, first: AudioTrackDetail | RunPending): Promise<AudioTrackDetail> {
  const deadline = Date.now() + RUN_DEADLINE_MS;
  let answer: AudioTrackDetail | RunPending = first;
  while (isPending(answer)) {
    if (Date.now() > deadline) throw new Error('La narración tardó demasiado. Vuelve a intentarlo.');
    const { ticket, retryAfterMs } = answer;
    await new Promise((resolve) => setTimeout(resolve, retryAfterMs || 2000));
    answer = await httpClient.get<AudioTrackDetail | RunPending>(
      `${base(id)}/runs/${encodeURIComponent(ticket)}`,
      { timeoutMs: RUN_POLL_TIMEOUT_MS },
    );
  }
  return answer;
}

export const listAudioTracks = (): Promise<AudioTrackSummary[]> => httpClient.get('/audio-tracks');

export const createAudioTrack = (input: { title?: string; scriptId?: string; projectId?: string }): Promise<AudioTrackDetail> =>
  httpClient.post('/audio-tracks', input);

export const getAudioTrack = (id: string): Promise<AudioTrackDetail> => httpClient.get(base(id));

export const updateAudioTrack = (id: string, patch: AudioTrackPatch): Promise<AudioTrackDetail> =>
  httpClient.patch(base(id), patch);

export const deleteAudioTrack = (id: string): Promise<void> => httpClient.delete(base(id));

export const syncAudioTrackScript = (id: string): Promise<AudioTrackDetail> => httpClient.post(`${base(id)}/sync-script`);

export const linkAudioTrackToProject = (id: string, projectId: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/link`, { projectId });

export const generateTake = async (id: string, blockId: string): Promise<AudioTrackDetail> =>
  settleRun(
    id,
    await httpClient.post<AudioTrackDetail | RunPending>(
      `${base(id)}/blocks/${encodeURIComponent(blockId)}/takes`,
      undefined,
      { timeoutMs: RUN_POLL_TIMEOUT_MS },
    ),
  );

export const chooseTake = (id: string, takeId: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/takes/${encodeURIComponent(takeId)}/choose`);

export const deleteTake = (id: string, takeId: string): Promise<AudioTrackDetail> =>
  httpClient.delete(`${base(id)}/takes/${encodeURIComponent(takeId)}`);

export const generateAllTakes = async (id: string): Promise<AudioTrackDetail> =>
  settleRun(
    id,
    await httpClient.post<AudioTrackDetail | RunPending>(`${base(id)}/generate`, undefined, {
      timeoutMs: RUN_POLL_TIMEOUT_MS,
    }),
  );

export const mixAudioTrack = (id: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/mix`, undefined, { timeoutMs: MEDIUM_TIMEOUT_MS });

export const proposeMusic = (id: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/music/propose`, undefined, { timeoutMs: MEDIUM_TIMEOUT_MS });

export const composeTrackMusic = (id: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/music/compose`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const suggestEffects = (id: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/effects/suggest`, undefined, { timeoutMs: MEDIUM_TIMEOUT_MS });

export const addEffect = (id: string, input: AudioCueInput): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/effects`, input);

export const updateEffect = (id: string, cueId: string, input: AudioCueInput): Promise<AudioTrackDetail> =>
  httpClient.patch(`${base(id)}/effects/${encodeURIComponent(cueId)}`, input);

export const deleteEffect = (id: string, cueId: string): Promise<AudioTrackDetail> =>
  httpClient.delete(`${base(id)}/effects/${encodeURIComponent(cueId)}`);

export const generateEffect = (id: string, cueId: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/effects/${encodeURIComponent(cueId)}/generate`, undefined, {
    timeoutMs: MEDIUM_TIMEOUT_MS,
  });

export const getAudioTrackCaptions = (id: string): Promise<{ srt: string }> => httpClient.get(`${base(id)}/captions`);

export const listAudioVersions = (id: string): Promise<AudioVersion[]> => httpClient.get(`${base(id)}/versions`);

export const saveAudioVersion = (id: string, label?: string): Promise<AudioVersion[]> =>
  httpClient.post(`${base(id)}/versions`, { label });

export const restoreAudioVersion = (id: string, versionId: string): Promise<AudioTrackDetail> =>
  httpClient.post(`${base(id)}/versions/${encodeURIComponent(versionId)}/restore`);
