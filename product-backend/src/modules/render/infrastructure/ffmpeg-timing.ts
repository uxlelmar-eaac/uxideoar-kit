import type { RenderScene, SceneTextPosition } from '../domain/render-storyboard';

const WORDS_PER_MINUTE = 150;
const MIN_DURATION_SECONDS = 5;
const MAX_DURATION_SECONDS = 120;
const MIN_SCENE_SECONDS = 1;
const DEFAULT_MAX_CHARS_PER_LINE = 42;
const DEFAULT_MAX_LINES = 13;

/** Duration is derived from the script so a longer text is not shown faster. */
export const estimateDurationSeconds = (scriptText: string): number => {
  const wordCount = scriptText.trim().split(/\s+/).filter(Boolean).length;
  const spokenSeconds = Math.round((wordCount / WORDS_PER_MINUTE) * 60);
  return Math.min(
    MAX_DURATION_SECONDS,
    Math.max(MIN_DURATION_SECONDS, spokenSeconds),
  );
};

/**
 * ffmpeg's drawtext does not wrap, so the script is wrapped before writing it.
 */
export const wrapScriptForFrame = (
  scriptText: string,
  maxCharsPerLine: number = DEFAULT_MAX_CHARS_PER_LINE,
  maxLines: number = DEFAULT_MAX_LINES,
): string => {
  const words = scriptText.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) {
    return lines.join('\n');
  }
  return [
    ...lines.slice(0, maxLines - 1),
    `${lines[maxLines - 1].slice(0, maxCharsPerLine - 1)}…`,
  ].join('\n');
};

/** Splits total duration across scenes in proportion to text length. */
export const distributeSceneSeconds = (
  scenes: readonly RenderScene[],
  totalSeconds: number,
): number[] => {
  if (scenes.length === 0) {
    return [];
  }
  const totalChars = scenes.reduce(
    (sum, scene) => sum + Math.max(1, scene.text.length),
    0,
  );
  const raw = scenes.map(
    (scene) => (Math.max(1, scene.text.length) / totalChars) * totalSeconds,
  );
  const floors = raw.map((value) =>
    Math.max(MIN_SCENE_SECONDS, Math.floor(value)),
  );
  const assigned = floors.reduce((sum, value) => sum + value, 0);
  if (assigned < totalSeconds) {
    floors[floors.length - 1] += totalSeconds - assigned;
  }
  return floors.map((value, index) => scenes[index].durationSeconds ?? value);
};

const srtTime = (seconds: number): string => {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const millis = Math.round((total - Math.floor(total)) * 1000);
  const pad = (value: number, size = 2): string =>
    String(value).padStart(size, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)},${pad(millis, 3)}`;
};

/** libass override tags: numpad alignment, so 8 is top centre and 2 bottom centre. */
const ALIGNMENT_TAG: Record<Exclude<SceneTextPosition, 'hidden'>, string> = {
  top: '{\\an8}',
  middle: '{\\an5}',
  bottom: '{\\an2}',
};

/** SubRip subtitles, one cue per scene. A hidden scene has no cue. */
export const buildSubtitleFile = (
  scenes: readonly RenderScene[],
  seconds: readonly number[],
): string => {
  let cursor = 0;
  const blocks: string[] = [];
  scenes.forEach((scene, index) => {
    const duration = seconds[index] ?? MIN_SCENE_SECONDS;
    const start = cursor;
    cursor += duration;
    if (scene.textPosition === 'hidden') return;
    const tag = scene.textPosition ? ALIGNMENT_TAG[scene.textPosition] : '';
    blocks.push(
      `${blocks.length + 1}\n${srtTime(start)} --> ${srtTime(cursor)}\n${tag}${scene.text}\n`,
    );
  });
  if (blocks.length === 0) {
    // ffmpeg rejects an empty SubRip file; one blank millisecond keeps the filter valid.
    return `1\n${srtTime(0)} --> ${srtTime(0.001)}\n \n\n`;
  }
  return `${blocks.join('\n')}\n`;
};
