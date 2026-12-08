/**
 * Voice and music generation rules (ElevenLabs). Pure: validation and parsing
 * of provider answers, so the client and the service stay thin.
 */

export const ELEVENLABS_PROVIDER_ID = 'elevenlabs';

export const NARRATION_MAX_CHARS = 5_000;
export const MUSIC_MIN_SECONDS = 10;
export const MUSIC_MAX_SECONDS = 120;
export const MUSIC_PROMPT_MAX_CHARS = 500;
export const VOICE_NAME_MAX_CHARS = 60;
export const VOICE_DESCRIPTION_MIN_CHARS = 20;
export const VOICE_DESCRIPTION_MAX_CHARS = 1_000;
export const CLONE_MAX_SAMPLES = 5;

export class AudioGenerationRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AudioGenerationRuleViolationError';
  }
}

export interface ProviderVoice {
  readonly id: string;
  readonly name: string;
  /** premade, cloned, generated or professional, as the provider reports it. */
  readonly category: string;
  readonly previewUrl: string | null;
}

const fail = (code: string, message: string): never => {
  throw new AudioGenerationRuleViolationError(code, message);
};

const trimmedWithin = (value: unknown, min: number, max: number, code: string, label: string): string => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) {
    fail(code, `${label} debe tener entre ${min} y ${max} caracteres.`);
  }
  return text;
};

export function assertNarrationText(text: unknown): string {
  return trimmedWithin(text, 1, NARRATION_MAX_CHARS, 'narration_text', 'El texto a narrar');
}

export function assertVoiceName(name: unknown): string {
  return trimmedWithin(name, 2, VOICE_NAME_MAX_CHARS, 'voice_name', 'El nombre de la voz');
}

export function assertVoiceDescription(description: unknown): string {
  return trimmedWithin(
    description,
    VOICE_DESCRIPTION_MIN_CHARS,
    VOICE_DESCRIPTION_MAX_CHARS,
    'voice_description',
    'La descripción de la voz',
  );
}

export function assertMusicRequest(prompt: unknown, seconds: unknown): { prompt: string; lengthMs: number } {
  const text = trimmedWithin(prompt, 3, MUSIC_PROMPT_MAX_CHARS, 'music_prompt', 'La descripción de la música');
  const value = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.round(seconds) : NaN;
  if (!(value >= MUSIC_MIN_SECONDS && value <= MUSIC_MAX_SECONDS)) {
    fail('music_length', `La música debe durar entre ${MUSIC_MIN_SECONDS} y ${MUSIC_MAX_SECONDS} segundos.`);
  }
  return { prompt: text, lengthMs: value * 1000 };
}

export function assertCloneSamples(assetIds: readonly number[]): readonly number[] {
  const unique = [...new Set(assetIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (unique.length === 0 || unique.length > CLONE_MAX_SAMPLES) {
    fail('clone_samples', `Elige entre 1 y ${CLONE_MAX_SAMPLES} audios de tu biblioteca para clonar la voz.`);
  }
  return unique;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** `GET /v2/voices` → the voices the user can narrate with. */
export function parseVoiceList(body: unknown): ProviderVoice[] {
  const voices = isRecord(body) && Array.isArray(body.voices) ? body.voices : [];
  return voices.flatMap((voice): ProviderVoice[] => {
    if (!isRecord(voice) || typeof voice.voice_id !== 'string') return [];
    return [
      {
        id: voice.voice_id,
        name: typeof voice.name === 'string' ? voice.name : voice.voice_id,
        category: typeof voice.category === 'string' ? voice.category : 'premade',
        previewUrl: typeof voice.preview_url === 'string' ? voice.preview_url : null,
      },
    ];
  });
}

/** `POST /v1/text-to-voice/design` → id of the first generated preview. */
export function parseDesignedVoiceId(body: unknown): string {
  const previews = isRecord(body) && Array.isArray(body.previews) ? body.previews : [];
  const first = previews.find((preview) => isRecord(preview) && typeof preview.generated_voice_id === 'string');
  if (!isRecord(first) || typeof first.generated_voice_id !== 'string') {
    return fail('voice_design', 'El proveedor no devolvió ninguna voz diseñada.');
  }
  return first.generated_voice_id;
}

/** `POST /v1/voices/add` and `POST /v1/text-to-voice` both answer with `voice_id`. */
export function parseCreatedVoiceId(body: unknown): string {
  if (!isRecord(body) || typeof body.voice_id !== 'string') {
    return fail('voice_create', 'El proveedor no devolvió la voz creada.');
  }
  return body.voice_id;
}

export const SOUND_EFFECT_PROMPT_MAX_CHARS = 300;

export function assertSoundEffectPrompt(prompt: unknown): string {
  return trimmedWithin(prompt, 3, SOUND_EFFECT_PROMPT_MAX_CHARS, 'sfx_prompt', 'La descripción del efecto');
}

/** ElevenLabs `voice_settings`, from the workshop's own names. */
export interface NarrationVoiceSettings {
  readonly speed: number;
  readonly stability: number;
  readonly similarity: number;
  readonly style: number;
}

export interface TimedSpeech {
  readonly bytes: Buffer;
  readonly characters: string[];
  readonly startSeconds: number[];
  readonly endSeconds: number[];
}

const numbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.map((item) => (typeof item === 'number' ? item : 0)) : [];

/** `POST /v1/text-to-speech/:voice/with-timestamps` → audio and one timing per character. */
export function parseTimedSpeech(body: unknown): TimedSpeech {
  if (!isRecord(body) || typeof body.audio_base64 !== 'string' || !body.audio_base64) {
    return fail('narration_audio', 'El proveedor no devolvió el audio de la narración.');
  }
  const alignment = isRecord(body.alignment) ? body.alignment : {};
  return {
    bytes: Buffer.from(body.audio_base64, 'base64'),
    characters: Array.isArray(alignment.characters) ? alignment.characters.map(String) : [],
    startSeconds: numbers(alignment.character_start_times_seconds),
    endSeconds: numbers(alignment.character_end_times_seconds),
  };
}

export interface CompositionSection {
  readonly label: string;
  readonly style: string;
  readonly durationMs: number;
}

/** The workshop music plan as an ElevenLabs `composition_plan`. */
export function toCompositionPlan(prompt: string, instrumental: boolean, sections: readonly CompositionSection[]) {
  const globalStyles = prompt
    .split(/[,;]/)
    .map((style) => style.trim())
    .filter(Boolean)
    .slice(0, 10);
  return {
    positive_global_styles: globalStyles,
    negative_global_styles: instrumental ? ['vocals', 'singing', 'lyrics'] : [],
    sections: sections.map((section) => ({
      section_name: section.label.slice(0, 100),
      positive_local_styles: section.style ? [section.style] : [],
      negative_local_styles: [],
      duration_ms: section.durationMs,
      lines: [],
    })),
  };
}

/** File name for a generated clip in the library. */
export function audioAssetName(prefix: string, text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${prefix}-${slug || 'audio'}.mp3`;
}
