import type { ImageOrientation } from '../../ai/domain/image-generation';
import {
  MAX_IMAGE_PROMPT_CHARACTERS,
  type VisualStyle,
} from '../../render/domain/visual-style';
import type { StoredScene } from '../../render/domain/stored-scenes';

/** Scenes with their own still, in the shape `scenes.json` stores. */
export type IllustratedScene = StoredScene;

/** `missing` paints only scenes without a still; `all` repaints every scene. */
export const ILLUSTRATE_MODES = ['missing', 'all'] as const;
export type IllustrateMode = (typeof ILLUSTRATE_MODES)[number];

/** Variants per request: enough to choose, few enough to keep the bill small. */
export const MAX_SCENE_IMAGE_VARIANTS = 4;

/**
 * Why some scenes kept the template background. The studio shows it on the
 * stage so the user knows the video is not broken.
 */
export type SceneImagesNotice = 'no_image_provider' | 'some_images_failed';

/** Agent log lines for each notice; the chat shows them under the stage. */
export const SCENE_IMAGE_NOTICES: Record<SceneImagesNotice, string> = {
  no_image_provider:
    'Images: no image provider connected (Grok, OpenAI or Gemini); scenes keep the style background.',
  some_images_failed:
    'Images: some scenes could not be illustrated and keep the style background.',
};

const PORTRAIT_FORMATS = new Set([
  'tiktok',
  'youtube-shorts',
  'instagram-reels',
  'instagram-feed',
  'facebook-feed',
]);
const SQUARE_FORMATS = new Set(['instagram-square', 'facebook']);

export const orientationForFormat = (formatId: string): ImageOrientation => {
  if (PORTRAIT_FORMATS.has(formatId)) return 'portrait';
  if (SQUARE_FORMATS.has(formatId)) return 'square';
  return 'landscape';
};

const MAX_SCENE_IN_PROMPT = 600;
const MAX_TOPIC_IN_PROMPT = 200;
const DEFAULT_IMAGE_STYLE = 'Cinematic, well lit, one clear subject.';

/**
 * The line every still of one video shares, so the scenes read as shots of
 * one sequence (same people, places and light) and not as unrelated pictures.
 * The image APIs take no reference image here, so the anchor is text.
 */
export const VISUAL_ANCHOR =
  'Continuity: same world as the other scenes of this video, recurring characters with identical appearance and clothing, same locations, colour palette and lighting.';

/**
 * Prompt for one scene. Text inside generated images comes out garbled and
 * fights the subtitles, so the prompt asks for none. A visual style replaces
 * the default style line; style and anchor are identical on every scene so
 * they match; the scene gives up characters so the whole prompt fits the
 * image APIs.
 */
export const sceneImagePrompt = (
  topic: string,
  sceneText: string,
  visualStyle: VisualStyle | null = null,
): string => {
  const subject = topic.trim().slice(0, MAX_TOPIC_IN_PROMPT);
  const about = subject ? `a short video about "${subject}"` : 'a short video';
  const style = visualStyle?.imagePromptStyle ?? DEFAULT_IMAGE_STYLE;
  const promptWith = (scene: string): string =>
    `Background illustration for ${about}. Scene: ${scene}. ${VISUAL_ANCHOR} No text, letters, captions or watermarks. ${style}`;
  const sceneBudget = Math.min(
    MAX_SCENE_IN_PROMPT,
    MAX_IMAGE_PROMPT_CHARACTERS - promptWith('').length,
  );
  return promptWith(sceneText.trim().slice(0, sceneBudget));
};

/** Runs `task` over `items` with at most `limit` in flight, keeping order. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export { parseStoredScenes } from '../../render/domain/stored-scenes';
