/**
 * The job body sent by the Uxideoar backend (`SidecarSceneEngine`). Every
 * field is plain data; anything out of range is refused before a frame is
 * drawn.
 */

export const TASKS = ['motion-graphics', 'whiteboard', 'cartoon', 'diagram', 'avatar-2d'] as const;
export type Task = (typeof TASKS)[number];

export interface MediaInput {
  readonly data: Buffer;
  readonly mimeType: string;
}

export interface AudioInput extends MediaInput {
  readonly seconds: number;
}

export interface ScenePayload {
  readonly task: Task;
  readonly spec: Readonly<Record<string, unknown>>;
  readonly text: string;
  readonly width: number;
  readonly height: number;
  readonly seconds: number;
  readonly framesPerSecond: number;
  readonly visualStyleId: string | null;
  readonly intensity: string;
  readonly sceneIndex: number;
  readonly sceneCount: number;
  readonly image: MediaInput | null;
  readonly audio: AudioInput | null;
}

export class PayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PayloadError';
  }
}

const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const numberIn = (value: unknown, min: number, max: number, name: string): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new PayloadError(`${name} must be between ${min} and ${max}.`);
  }
  return parsed;
};

const evenSide = (value: unknown, name: string): number => {
  const side = Math.round(numberIn(value, 64, 3840, name));
  return side - (side % 2);
};

const isTask = (value: unknown): value is Task => typeof value === 'string' && (TASKS as readonly string[]).includes(value);

const mediaOf = (value: unknown, kind: 'image' | 'audio'): MediaInput | null => {
  const raw = record(value);
  if (typeof raw.data !== 'string' || raw.data.length === 0) return null;
  const data = Buffer.from(raw.data, 'base64');
  if (data.length === 0) return null;
  if (data.length > MAX_MEDIA_BYTES) throw new PayloadError(`The ${kind} is too large.`);
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType : '';
  if (!mimeType.startsWith(`${kind}/`)) throw new PayloadError(`The ${kind} has no ${kind} mime type.`);
  return { data, mimeType };
};

export const parsePayload = (body: unknown): ScenePayload => {
  const raw = record(body);
  if (!isTask(raw.task)) throw new PayloadError(`Unknown task. Known tasks: ${TASKS.join(', ')}.`);
  const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 2000) : '';
  const audioMedia = mediaOf(raw.audio, 'audio');
  const audioSeconds = Number(record(raw.audio).seconds);
  return {
    task: raw.task,
    spec: record(raw.spec),
    text,
    width: evenSide(raw.width, 'width'),
    height: evenSide(raw.height, 'height'),
    seconds: numberIn(raw.seconds, 0.5, 120, 'seconds'),
    framesPerSecond: Math.round(numberIn(raw.framesPerSecond ?? 30, 12, 60, 'framesPerSecond')),
    visualStyleId: typeof raw.visualStyleId === 'string' ? raw.visualStyleId : null,
    intensity: typeof raw.intensity === 'string' ? raw.intensity : 'media',
    sceneIndex: Math.max(0, Math.floor(Number(raw.sceneIndex) || 0)),
    sceneCount: Math.max(1, Math.floor(Number(raw.sceneCount) || 1)),
    image: mediaOf(raw.image, 'image'),
    audio:
      audioMedia === null
        ? null
        : { ...audioMedia, seconds: Number.isFinite(audioSeconds) && audioSeconds > 0 ? audioSeconds : 0 },
  };
};

/** Typed reads of the loose spec, so a template never trusts its shape. */
export const specText = (spec: ScenePayload['spec'], key: string, max = 200): string | null => {
  const value = spec[key];
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
};

export const specTexts = (spec: ScenePayload['spec'], key: string, maxItems = 8, max = 80): string[] => {
  const value = spec[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').slice(0, maxItems).map((item) => item.trim().slice(0, max))
    : [];
};

export const specNumbers = (spec: ScenePayload['spec'], key: string, maxItems = 8): number[] => {
  const value = spec[key];
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)).slice(0, maxItems)
    : [];
};

export const specChoice = <T extends string>(spec: ScenePayload['spec'], key: string, options: readonly T[], fallback: T): T => {
  const value = spec[key];
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback;
};

export const firstSentence = (text: string, max = 90): string => {
  const sentence = (text.split(/(?<=[.!?])\s+/u)[0] ?? text).trim();
  return sentence.length <= max ? sentence : `${sentence.slice(0, max - 1).trimEnd()}…`;
};
