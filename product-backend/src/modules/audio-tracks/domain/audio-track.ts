import { z } from 'zod';
import { SCRIPT_BLOCK_KINDS, type ScriptBlock } from '../../scripts/domain/script-blocks';

/**
 * Rules of an audio track: the narratable copy of a script, the voice, the
 * music plan, the sound effects and the mix. Pure: the services stay thin.
 */

export const AUDIO_ENGINES = ['edge', 'elevenlabs'] as const;
export type AudioEngine = (typeof AUDIO_ENGINES)[number];

export const MAX_TRACK_BLOCKS = 24;
export const MAX_TRACK_BLOCK_CHARS = 4000;
export const MAX_MUSIC_SECTIONS = 8;
export const MAX_SFX_CUES = 24;
export const MUSIC_SECTION_MIN_MS = 3_000;
export const MUSIC_SECTION_MAX_MS = 120_000;
export const SFX_MIN_SECONDS = 0.5;
export const SFX_MAX_SECONDS = 22;
export const TITLE_MAX_CHARS = 120;

export class AudioTrackRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AudioTrackRuleError';
  }
}

const trackBlockSchema = z.object({
  id: z.string().trim().min(1).max(40),
  kind: z.enum(SCRIPT_BLOCK_KINDS),
  /** What the narrator reads, with `[pausa 1s]` and `*énfasis*` marks. */
  text: z.string().max(MAX_TRACK_BLOCK_CHARS),
  /** The script text this block was copied from, to tell when the script moved on. */
  sourceText: z.string().max(MAX_TRACK_BLOCK_CHARS).default(''),
});
export type TrackBlock = z.infer<typeof trackBlockSchema>;

const voiceSettingsSchema = z.object({
  speed: z.number().min(0.7).max(1.2).default(1),
  stability: z.number().min(0).max(1).default(0.5),
  similarity: z.number().min(0).max(1).default(0.75),
  style: z.number().min(0).max(1).default(0),
  /** Hertz, edge-tts only. */
  pitchHz: z.number().int().min(-50).max(50).default(0),
});
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

const mixSchema = z.object({
  voiceGain: z.number().min(0).max(2).default(1),
  musicGain: z.number().min(0).max(1).default(0.25),
  sfxGain: z.number().min(0).max(2).default(0.8),
  ducking: z.boolean().default(true),
  fadeInMs: z.number().int().min(0).max(10_000).default(1_000),
  fadeOutMs: z.number().int().min(0).max(10_000).default(2_000),
  /** Silence between two blocks of narration. */
  gapMs: z.number().int().min(0).max(3_000).default(350),
});
export type AudioMix = z.infer<typeof mixSchema>;

const musicSectionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  blockId: z.string().max(40).nullable().default(null),
  label: z.string().trim().min(1).max(60),
  style: z.string().trim().max(200).default(''),
  durationMs: z.number().int().min(MUSIC_SECTION_MIN_MS).max(MUSIC_SECTION_MAX_MS),
});
export type MusicSection = z.infer<typeof musicSectionSchema>;

const musicPlanSchema = z.object({
  prompt: z.string().trim().max(500).default(''),
  instrumental: z.boolean().default(true),
  sections: z.array(musicSectionSchema).max(MAX_MUSIC_SECTIONS).default([]),
});
export type MusicPlan = z.infer<typeof musicPlanSchema>;

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = voiceSettingsSchema.parse({});
export const DEFAULT_MIX: AudioMix = mixSchema.parse({});
export const EMPTY_MUSIC_PLAN: MusicPlan = musicPlanSchema.parse({});

const fail = (code: string, message: string): never => {
  throw new AudioTrackRuleError(code, message);
};

export const isAudioEngine = (value: unknown): value is AudioEngine =>
  typeof value === 'string' && (AUDIO_ENGINES as readonly string[]).includes(value);

/** Stored values read leniently: anything broken falls back to the defaults. */
export function parseTrackBlocks(value: unknown): TrackBlock[] {
  const parsed = z.array(trackBlockSchema).max(MAX_TRACK_BLOCKS).safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function parseVoiceSettings(value: unknown): VoiceSettings {
  const parsed = voiceSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_VOICE_SETTINGS;
}

export function parseMix(value: unknown): AudioMix {
  const parsed = mixSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_MIX;
}

export function parseMusicPlan(value: unknown): MusicPlan {
  const parsed = musicPlanSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : EMPTY_MUSIC_PLAN;
}

/** Values sent by the workshop are checked strictly: a typo should not reset a slider. */
export function assertTrackBlocks(value: unknown): TrackBlock[] {
  const parsed = z.array(trackBlockSchema).max(MAX_TRACK_BLOCKS).safeParse(value);
  if (!parsed.success) return fail('blocks_invalid', 'Los bloques de la pista no tienen la forma esperada.');
  if (new Set(parsed.data.map((block) => block.id)).size !== parsed.data.length) {
    fail('blocks_duplicated', 'Dos bloques de la pista tienen el mismo id.');
  }
  return parsed.data;
}

export function assertVoiceSettings(value: unknown): VoiceSettings {
  const parsed = voiceSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : fail('voice_settings', 'Los ajustes de voz están fuera de rango.');
}

export function assertMix(value: unknown): AudioMix {
  const parsed = mixSchema.safeParse(value);
  return parsed.success ? parsed.data : fail('mix_invalid', 'Los valores de la mezcla están fuera de rango.');
}

export function assertMusicPlan(value: unknown): MusicPlan {
  const parsed = musicPlanSchema.safeParse(value);
  if (!parsed.success) return fail('music_plan', 'El plan de música no tiene la forma esperada.');
  if (new Set(parsed.data.sections.map((section) => section.id)).size !== parsed.data.sections.length) {
    fail('music_plan', 'Dos secciones de la música tienen el mismo id.');
  }
  return parsed.data;
}

export function assertSfxSeconds(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !(value >= SFX_MIN_SECONDS && value <= SFX_MAX_SECONDS)) {
    return fail('sfx_length', `Un efecto dura entre ${SFX_MIN_SECONDS} y ${SFX_MAX_SECONDS} segundos.`);
  }
  return Math.round(value * 10) / 10;
}

/** A fresh narration copy of the script: the text starts as the script says it. */
export function blocksFromScript(blocks: readonly ScriptBlock[]): TrackBlock[] {
  return blocks
    .filter((block) => block.text.trim())
    .slice(0, MAX_TRACK_BLOCKS)
    .map((block) => ({ id: block.id, kind: block.kind, text: block.text.trim(), sourceText: block.text.trim() }));
}

/** Ids of the track blocks whose script text changed (or vanished) since they were copied. */
export function staleBlockIds(track: readonly TrackBlock[], script: readonly ScriptBlock[]): string[] {
  const current = new Map(script.map((block) => [block.id, block.text.trim()]));
  return track.filter((block) => current.get(block.id) !== block.sourceText).map((block) => block.id);
}

/** True when the script gained, lost or edited a block since the last sync. */
export function scriptChanged(track: readonly TrackBlock[], script: readonly ScriptBlock[]): boolean {
  const narratable = script.filter((block) => block.text.trim());
  return narratable.length !== track.length || staleBlockIds(track, narratable).length > 0;
}

/**
 * Brings the script's changes in: edited blocks take the new script text (and
 * lose their pause marks), untouched ones keep the narrator's marks.
 */
export function syncBlocksWithScript(track: readonly TrackBlock[], script: readonly ScriptBlock[]): TrackBlock[] {
  const previous = new Map(track.map((block) => [block.id, block]));
  return blocksFromScript(script).map((fresh) => {
    const kept = previous.get(fresh.id);
    return kept && kept.sourceText === fresh.sourceText ? kept : fresh;
  });
}
