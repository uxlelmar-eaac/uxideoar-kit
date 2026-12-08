import type { AudioCue, AudioTake, AudioTrack } from '@prisma/client';
import { parseProgress, type ProgressStep } from '../../research/domain/research-progress';
import { parseScriptBlocks } from '../../scripts/domain/script-blocks';
import {
  isAudioEngine,
  parseMix,
  parseMusicPlan,
  parseTrackBlocks,
  parseVoiceSettings,
  scriptChanged,
  staleBlockIds,
  type AudioEngine,
  type AudioMix,
  type MusicPlan,
  type TrackBlock,
  type VoiceSettings,
} from '../domain/audio-track';
import { buildTimeline, parseCaptionWords, timelineLengthMs, type CaptionWord, type TimelineEntry } from '../domain/captions';
import { estimateNarrationMs } from '../domain/narration-markup';

export const assetUrl = (assetId: number | null): string | null =>
  assetId === null ? null : `/backend/assets/${assetId}/content`;

export interface AudioTakeView {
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

export interface AudioCueView {
  id: string;
  blockId: string | null;
  offsetMs: number;
  durationMs: number | null;
  prompt: string;
  assetId: number | null;
  url: string | null;
  gain: number;
}

export interface AudioTrackSummaryView {
  id: string;
  title: string;
  status: AudioTrack['status'];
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

export interface AudioTrackDetailView extends AudioTrackSummaryView {
  blocks: TrackBlock[];
  voiceId: string | null;
  voiceSettings: VoiceSettings;
  mix: AudioMix;
  musicPlan: MusicPlan;
  musicAsset: { id: number; url: string } | null;
  takes: AudioTakeView[];
  cues: AudioCueView[];
  timeline: TimelineEntry[];
  /** The script gained, lost or edited blocks since the track copied it. */
  scriptChanged: boolean;
  /** Track blocks whose script text changed. */
  staleBlockIds: string[];
  voiceUrl: string | null;
  bedUrl: string | null;
  captions: CaptionWord[];
  progress: ProgressStep[];
  lastError: string | null;
  projects: Array<{ id: string; title: string }>;
}

type TrackRow = AudioTrack & {
  script: { id: string; title: string; blocks?: unknown } | null;
  takes: AudioTake[];
  cues: AudioCue[];
  _count: { projects: number };
};

const chosenTakes = (blocks: readonly TrackBlock[], takes: readonly AudioTake[]) =>
  new Map(
    takes
      .filter((take) => take.chosen && blocks.some((block) => block.id === take.blockId))
      .map((take) => [take.blockId, take]),
  );

/** Where each block sits on the track: chosen takes, estimates for the rest. */
export function timelineOf(
  blocks: readonly TrackBlock[],
  takes: readonly AudioTake[],
  mix: AudioMix,
  settings: VoiceSettings,
): TimelineEntry[] {
  const textById = new Map(blocks.map((block) => [block.id, block.text]));
  return buildTimeline(blocks, chosenTakes(blocks, takes), mix.gapMs, (blockId) =>
    estimateNarrationMs(textById.get(blockId) ?? '', settings.speed),
  );
}

export function toSummaryView(row: TrackRow): AudioTrackSummaryView {
  const blocks = parseTrackBlocks(row.blocks);
  const timeline = timelineOf(blocks, row.takes, parseMix(row.mix), parseVoiceSettings(row.voiceSettings));
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    engine: isAudioEngine(row.engine) ? row.engine : 'edge',
    script: row.script ? { id: row.script.id, title: row.script.title } : null,
    blockCount: blocks.length,
    narratedCount: chosenTakes(blocks, row.takes).size,
    lengthMs: timelineLengthMs(timeline),
    hasMusic: row.musicAssetId !== null,
    effectCount: row.cues.length,
    projectCount: row._count.projects,
    previewUrl: assetUrl(row.previewAssetId),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTakeView(take: AudioTake, blocks: readonly TrackBlock[]): AudioTakeView {
  const block = blocks.find((item) => item.id === take.blockId);
  return {
    id: take.id,
    blockId: take.blockId,
    text: take.text,
    engine: take.engine,
    voiceId: take.voiceId,
    assetId: take.assetId,
    url: assetUrl(take.assetId)!,
    durationMs: take.durationMs,
    chosen: take.chosen,
    outdated: block !== undefined && block.text !== take.text,
    createdAt: take.createdAt.toISOString(),
  };
}

export function toCueView(cue: AudioCue): AudioCueView {
  return {
    id: cue.id,
    blockId: cue.blockId,
    offsetMs: cue.offsetMs,
    durationMs: cue.durationMs,
    prompt: cue.prompt,
    assetId: cue.assetId,
    url: assetUrl(cue.assetId),
    gain: cue.gain,
  };
}

export function toDetailView(
  row: TrackRow & { projects: Array<{ id: string; title: string }> },
): AudioTrackDetailView {
  const blocks = parseTrackBlocks(row.blocks);
  const mix = parseMix(row.mix);
  const voiceSettings = parseVoiceSettings(row.voiceSettings);
  const scriptBlocks = row.script ? parseScriptBlocks(row.script.blocks) : null;
  return {
    ...toSummaryView(row),
    blocks,
    voiceId: row.voiceId,
    voiceSettings,
    mix,
    musicPlan: parseMusicPlan(row.musicPlan),
    musicAsset: row.musicAssetId === null ? null : { id: row.musicAssetId, url: assetUrl(row.musicAssetId)! },
    takes: row.takes.map((take) => toTakeView(take, blocks)),
    cues: row.cues.map(toCueView),
    timeline: timelineOf(blocks, row.takes, mix, voiceSettings),
    scriptChanged: scriptBlocks ? scriptChanged(blocks, scriptBlocks) : false,
    staleBlockIds: scriptBlocks ? staleBlockIds(blocks, scriptBlocks) : [],
    voiceUrl: assetUrl(row.voiceAssetId),
    bedUrl: assetUrl(row.bedAssetId),
    captions: parseCaptionWords(row.captions),
    progress: parseProgress(row.progress),
    lastError: row.lastError,
    projects: row.projects,
  };
}
