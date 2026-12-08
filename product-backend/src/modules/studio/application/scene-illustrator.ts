import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { AssetView } from '../../assets/application/asset.service';
import type { ImageGenerationService } from '../../ai/application/image-generation.service';
import type { ImageOrientation } from '../../ai/domain/image-generation';
import type { StoredScene } from '../../render/domain/stored-scenes';
import type { VisualStyle } from '../../render/domain/visual-style';
import {
  MAX_SCENE_IMAGE_VARIANTS,
  mapWithConcurrency,
  sceneImagePrompt,
  type IllustrateMode,
  type SceneImagesNotice,
} from './studio-scene-images';

/** Image APIs take 10-30 s each; three at a time keeps a 10-scene video near a minute. */
const IMAGE_CONCURRENCY = 3;

const logger = new Logger('SceneIllustrator');

/** What every image of one storyboard shares: the topic, the frame and the look. */
export interface ImageContext {
  readonly topic: string;
  readonly orientation: ImageOrientation;
  readonly visualStyle: VisualStyle | null;
}

export interface SceneImagesInput {
  readonly text: string;
  readonly imagePrompt?: string;
  readonly visualStyleId?: string | null;
  readonly count?: number;
}

export interface SceneImagesResult {
  readonly assets: AssetView[];
  readonly failedCount: number;
}

export interface IllustrateResult<T> {
  readonly scenes: T[];
  readonly notice: SceneImagesNotice | null;
  readonly generatedCount: number;
}

export const promptSubject = (scene: {
  text: string;
  imagePrompt?: string;
}): string => scene.imagePrompt?.trim() || scene.text;

/** Paints the scenes the mode selects; a new still joins the scene history. */
export async function illustrateScenes<T extends StoredScene>(
  images: ImageGenerationService | null,
  ownerId: number,
  scenes: T[],
  context: ImageContext,
  mode: IllustrateMode,
): Promise<IllustrateResult<T>> {
  const wants = (scene: T): boolean =>
    scene.text.trim().length > 0 &&
    (mode === 'all' || scene.backgroundId === null);
  if (!scenes.some(wants)) return { scenes, notice: null, generatedCount: 0 };
  if (!images)
    return { scenes, notice: 'no_image_provider', generatedCount: 0 };
  let hasNoProvider = false;
  let failedCount = 0;
  let generatedCount = 0;
  const illustrated = await mapWithConcurrency(
    scenes,
    IMAGE_CONCURRENCY,
    async scene => {
      if (!wants(scene) || hasNoProvider) return scene;
      try {
        const asset = await images.generate(
          ownerId,
          sceneImagePrompt(
            context.topic,
            promptSubject(scene),
            context.visualStyle,
          ),
          context.orientation,
        );
        generatedCount += 1;
        return {
          ...scene,
          backgroundId: asset.id,
          history: [...(scene.history ?? []), asset.id],
        };
      } catch (error) {
        if (error instanceof ServiceUnavailableException) {
          hasNoProvider = true;
        } else {
          failedCount += 1;
          logger.warn(
            `Scene image failed for user ${ownerId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        return scene;
      }
    },
  );
  const notice: SceneImagesNotice | null = hasNoProvider
    ? 'no_image_provider'
    : failedCount > 0
      ? 'some_images_failed'
      : null;
  return { scenes: illustrated, notice, generatedCount };
}

/** Variants for one scene; the caller decides which one the scene uses. */
export async function sceneImageVariants(
  images: ImageGenerationService | null,
  ownerId: number,
  input: SceneImagesInput,
  context: ImageContext,
): Promise<SceneImagesResult> {
  if (!images) {
    throw new ServiceUnavailableException(
      'Conecta una clave de Grok, OpenAI o Gemini para generar imágenes.',
    );
  }
  const count = Math.min(
    Math.max(1, input.count ?? 1),
    MAX_SCENE_IMAGE_VARIANTS,
  );
  const prompt = sceneImagePrompt(
    context.topic,
    promptSubject(input),
    context.visualStyle,
  );
  let firstError: unknown = null;
  const results = await mapWithConcurrency(
    Array.from({ length: count }),
    IMAGE_CONCURRENCY,
    async () => {
      try {
        return await images.generate(ownerId, prompt, context.orientation);
      } catch (error) {
        firstError ??= error;
        return null;
      }
    },
  );
  const assets = results.filter((asset): asset is AssetView => asset !== null);
  if (assets.length === 0) throw firstError;
  return { assets, failedCount: count - assets.length };
}
