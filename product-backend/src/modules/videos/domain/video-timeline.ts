import {
  assertStoryboardInput,
  buildStoryboard,
  storyboardToScript,
  type RenderScene,
  type RenderSceneInput,
} from '../../render/domain/render-storyboard';
import {
  COVER_HOLD_SECONDS,
  coverHook,
} from '../../render/infrastructure/cover-card';
import {
  distributeSceneSeconds,
  estimateDurationSeconds,
} from '../../render/infrastructure/ffmpeg-timing';
import type { TimelineScene } from './video';

/**
 * Where each scene sits in the rendered video, with the same rules as the
 * engine: an opening card, then the scenes sharing the narration length.
 */
export function buildVideoTimeline(input: {
  scriptText: string;
  scenes: readonly RenderSceneInput[] | undefined;
  /** Narration length; null estimates it from the text. */
  narrationMs: number | null;
}): TimelineScene[] {
  let scenes: readonly RenderScene[];
  try {
    scenes =
      input.scenes && input.scenes.length > 0
        ? assertStoryboardInput(input.scenes).scenes
        : buildStoryboard(input.scriptText).scenes;
  } catch {
    return [];
  }
  if (scenes.length === 0) return [];
  const seconds =
    input.narrationMs !== null && input.narrationMs > 0
      ? Math.max(1, Math.ceil(input.narrationMs / 1000))
      : estimateDurationSeconds(storyboardToScript({ scenes }));
  const body = distributeSceneSeconds(scenes, seconds);
  const timeline: TimelineScene[] = [
    {
      index: 0,
      text: coverHook(scenes.map(scene => scene.text).join(' ')),
      backgroundId: null,
      startMs: 0,
      endMs: COVER_HOLD_SECONDS * 1000,
    },
  ];
  let cursor = COVER_HOLD_SECONDS * 1000;
  scenes.forEach((scene, position) => {
    const length = Math.round((body[position] ?? 1) * 1000);
    timeline.push({
      index: position + 1,
      text: scene.text,
      backgroundId: scene.backgroundId,
      startMs: cursor,
      endMs: cursor + length,
      ...(scene.motion ? { motion: scene.motion } : {}),
      ...(scene.transition ? { transition: scene.transition } : {}),
    });
    cursor += length;
  });
  return timeline;
}

export const timelineDurationMs = (
  timeline: readonly TimelineScene[],
): number => timeline.at(-1)?.endMs ?? 0;
