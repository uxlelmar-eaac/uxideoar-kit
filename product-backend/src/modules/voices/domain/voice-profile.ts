import { NARRATION_VOICE_IDS } from '../../render/domain/render-job.type';

/**
 * Voices kept in the user's library: a catalog voice or a locally cloned one,
 * plus pitch, speed and timbre. Pure rules; messages reach the user as-is,
 * hence Spanish.
 */

export const VOICE_PROFILE_ENGINES = ['edge', 'clone'] as const;
export type VoiceProfileEngine = (typeof VOICE_PROFILE_ENGINES)[number];

export const PITCH_LIMIT = 12;
export const TIMBRE_LIMIT = 6;
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 2;
export const VOICE_PROFILE_NAME_MAX = 60;
export const PREVIEW_TEXT_MAX = 300;
export const DEFAULT_PREVIEW_TEXT =
  'Hola, esta es mi voz en el estudio. Así sonará la narración de tus videos.';
/** Chatterbox needs a few seconds of speech; more than ~20 s adds nothing. */
export const CLONE_SAMPLE_MIN_SECONDS = 4;
export const CLONE_SAMPLE_MAX_SECONDS = 20;

export interface VoiceAdjustments {
  readonly pitchSemitones: number;
  readonly speed: number;
  readonly timbreSemitones: number;
}

export const NEUTRAL_ADJUSTMENTS: VoiceAdjustments = {
  pitchSemitones: 0,
  speed: 1,
  timbreSemitones: 0,
};

export class VoiceProfileRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'VoiceProfileRuleError';
  }
}

const fail = (code: string, message: string): never => {
  throw new VoiceProfileRuleError(code, message);
};

const LIBRARY_PREFIX = 'lib:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How a saved voice is picked in any voice selector. */
export const libraryVoiceRef = (id: string): string => `${LIBRARY_PREFIX}${id}`;

/** The profile id inside `lib:<uuid>`, or null for anything else. */
export const libraryVoiceId = (
  ref: string | null | undefined,
): string | null => {
  if (!ref?.startsWith(LIBRARY_PREFIX)) return null;
  const id = ref.slice(LIBRARY_PREFIX.length);
  return UUID.test(id) ? id.toLowerCase() : null;
};

export const isCatalogVoice = (id: string | null | undefined): boolean =>
  !!id && (NARRATION_VOICE_IDS as readonly string[]).includes(id);

/** A voice any selector may store: a catalog voice or one of the library. */
export const isNarrationVoiceRef = (id: string | null | undefined): boolean =>
  isCatalogVoice(id) || libraryVoiceId(id) !== null;

const within = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  code: string,
  message: string,
): number => {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value))
    return fail(code, message);
  if (value < min || value > max) return fail(code, message);
  return Math.round(value * 100) / 100;
};

export function assertAdjustments(
  input: Partial<Record<keyof VoiceAdjustments, unknown>>,
  base: VoiceAdjustments = NEUTRAL_ADJUSTMENTS,
): VoiceAdjustments {
  return {
    pitchSemitones: within(
      input.pitchSemitones,
      base.pitchSemitones,
      -PITCH_LIMIT,
      PITCH_LIMIT,
      'voice_pitch',
      `El tono va de -${PITCH_LIMIT} (más grave) a +${PITCH_LIMIT} (más aguda).`,
    ),
    speed: within(
      input.speed,
      base.speed,
      SPEED_MIN,
      SPEED_MAX,
      'voice_speed',
      `La velocidad va de ${SPEED_MIN}× a ${SPEED_MAX}×.`,
    ),
    timbreSemitones: within(
      input.timbreSemitones,
      base.timbreSemitones,
      -TIMBRE_LIMIT,
      TIMBRE_LIMIT,
      'voice_timbre',
      `El timbre va de -${TIMBRE_LIMIT} (más oscuro) a +${TIMBRE_LIMIT} (más brillante).`,
    ),
  };
}

export function assertProfileName(name: unknown): string {
  const text = typeof name === 'string' ? name.trim() : '';
  if (text.length < 2 || text.length > VOICE_PROFILE_NAME_MAX) {
    fail(
      'voice_name',
      `El nombre de la voz debe tener entre 2 y ${VOICE_PROFILE_NAME_MAX} caracteres.`,
    );
  }
  return text;
}

export function assertPreviewText(text: unknown): string {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) return DEFAULT_PREVIEW_TEXT;
  if (value.length > PREVIEW_TEXT_MAX) {
    fail(
      'voice_preview_text',
      `La frase de prueba admite hasta ${PREVIEW_TEXT_MAX} caracteres.`,
    );
  }
  return value;
}

export function assertCloneSampleSeconds(seconds: number): void {
  if (!(seconds >= CLONE_SAMPLE_MIN_SECONDS)) {
    fail(
      'voice_sample_short',
      `La muestra dura ${seconds.toFixed(1)} s; graba al menos ${CLONE_SAMPLE_MIN_SECONDS} s de voz clara.`,
    );
  }
}

export const isNeutral = (adjustments: VoiceAdjustments): boolean =>
  adjustments.pitchSemitones === 0 &&
  adjustments.speed === 1 &&
  adjustments.timbreSemitones === 0;

const ratio = (semitones: number): number => 2 ** (semitones / 12);
const fixed = (value: number): string => String(Math.round(value * 1e6) / 1e6);

/** `atempo` accepts 0.5–100 per instance; chain two for anything slower. */
const tempoChain = (factor: number): string[] =>
  factor < 0.5
    ? ['atempo=0.5', `atempo=${fixed(factor / 0.5)}`]
    : [`atempo=${fixed(factor)}`];

/**
 * The FFmpeg audio filter for the adjustments, or null when they are neutral.
 *
 * Timbre moves the formants: resampling shifts pitch, formants and tempo by
 * the same ratio, then Rubber Band (formant preserving) puts pitch and tempo
 * where they belong. Without Rubber Band the pitch is shifted by resampling
 * and the tempo restored with `atempo`; timbre then follows the pitch.
 */
export function voiceAdjustFilter(
  adjustments: VoiceAdjustments,
  sampleRate: number,
  rubberband: boolean,
): string | null {
  if (isNeutral(adjustments)) return null;
  const pitch = ratio(adjustments.pitchSemitones);
  if (rubberband) {
    const formant = ratio(adjustments.timbreSemitones);
    const steps =
      adjustments.timbreSemitones === 0
        ? []
        : [
            `asetrate=${Math.round(sampleRate * formant)}`,
            `aresample=${sampleRate}`,
          ];
    return [
      ...steps,
      `rubberband=pitch=${fixed(pitch / formant)}:tempo=${fixed(adjustments.speed / formant)}:formant=preserved:pitchq=quality`,
    ].join(',');
  }
  const shift = pitch * ratio(adjustments.timbreSemitones);
  const steps =
    shift === 1
      ? []
      : [
          `asetrate=${Math.round(sampleRate * shift)}`,
          `aresample=${sampleRate}`,
        ];
  return [...steps, ...tempoChain(adjustments.speed / shift)].join(',');
}

/** Word timings scale with speed: `00:00:01.500` read at 1.5× starts at 1 s. */
export function rescaleSubtitleTimes(subtitles: string, speed: number): string {
  if (speed === 1) return subtitles;
  return subtitles.replace(
    /(\d{2}):(\d{2}):(\d{2})([.,])(\d{3})/g,
    (_, h, m, s, sep, ms) => {
      const total =
        (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(ms);
      const scaled = Math.round(total / speed);
      const pad = (value: number, size = 2) =>
        String(value).padStart(size, '0');
      return `${pad(Math.floor(scaled / 3_600_000))}:${pad(Math.floor(scaled / 60_000) % 60)}:${pad(Math.floor(scaled / 1000) % 60)}${sep}${pad(scaled % 1000, 3)}`;
    },
  );
}
