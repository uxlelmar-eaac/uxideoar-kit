/**
 * The preview splits time with the same rule as the render (backend
 * `ffmpeg-timing.ts`): the whole length comes from the narration, or from the
 * word count when there is none, and each scene gets a share proportional to
 * its text unless it has its own seconds.
 */

const WORDS_PER_MINUTE = 150;
const MIN_DURATION_SECONDS = 5;
const MAX_DURATION_SECONDS = 120;
const MIN_SCENE_SECONDS = 1;

export type TimedScene = { text: string; durationSeconds?: number };

export type SceneTimeSpan = {
  index: number;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
};

export function estimateDurationSeconds(scriptText: string): number {
  const wordCount = scriptText.trim().split(/\s+/).filter(Boolean).length;
  const spokenSeconds = Math.round((wordCount / WORDS_PER_MINUTE) * 60);
  return Math.min(MAX_DURATION_SECONDS, Math.max(MIN_DURATION_SECONDS, spokenSeconds));
}

export function distributeSceneSeconds(
  scenes: readonly TimedScene[],
  totalSeconds: number,
): number[] {
  if (scenes.length === 0) return [];
  const lengthOf = (scene: TimedScene) => Math.max(1, scene.text.length);
  const totalChars = scenes.reduce((sum, scene) => sum + lengthOf(scene), 0);
  const floors = scenes.map(scene =>
    Math.max(MIN_SCENE_SECONDS, Math.floor((lengthOf(scene) / totalChars) * totalSeconds)),
  );
  const assigned = floors.reduce((sum, value) => sum + value, 0);
  if (assigned < totalSeconds) floors[floors.length - 1] += totalSeconds - assigned;
  return floors.map((value, index) => scenes[index].durationSeconds ?? value);
}

/** Seconds per scene as the render will cut them. */
export function sceneSecondsFor(
  scenes: readonly TimedScene[],
  narrationSeconds: number | null = null,
): number[] {
  const total =
    narrationSeconds !== null && Number.isFinite(narrationSeconds) && narrationSeconds > 0
      ? Math.max(1, Math.ceil(narrationSeconds))
      : estimateDurationSeconds(scenes.map(scene => scene.text).join('\n\n'));
  return distributeSceneSeconds(scenes, total);
}

export function buildSceneTimeSpans(seconds: readonly number[]): SceneTimeSpan[] {
  let cursor = 0;
  return seconds.map((durationSeconds, index) => {
    const startSeconds = cursor;
    cursor += durationSeconds;
    return { index, startSeconds, endSeconds: cursor, durationSeconds };
  });
}

export function activeSceneIndexAt(spans: readonly SceneTimeSpan[], currentSeconds: number): number {
  if (spans.length === 0) return -1;
  const last = spans[spans.length - 1];
  if (currentSeconds >= last.endSeconds) return last.index;
  const hit = spans.find(
    span => currentSeconds >= span.startSeconds && currentSeconds < span.endSeconds,
  );
  return hit?.index ?? 0;
}

export function sceneSpanSeconds(
  seconds: readonly number[],
  index: number,
): { startSeconds: number; endSeconds: number } {
  const span = buildSceneTimeSpans(seconds)[index];
  return span
    ? { startSeconds: span.startSeconds, endSeconds: span.endSeconds }
    : { startSeconds: 0, endSeconds: 0 };
}
