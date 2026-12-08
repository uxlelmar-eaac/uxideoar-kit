import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import { ImageGenerationService } from '../../ai/application/image-generation.service';
import {
  StoryboardRuleViolationError,
  assertStoryboardInput,
  buildStoryboard,
  type RenderStoryboard,
} from '../../render/domain/render-storyboard';
import type { SceneKind } from '../../render/domain/scene-kind';
import { planSceneKinds } from '../../render/domain/scene-kind-planner';
import { storedSceneOf, type StoredScene } from '../../render/domain/stored-scenes';
import { visualStyleOrNull } from '../../render/domain/visual-style';
import {
  illustrateScenes,
  sceneImageVariants,
  type ImageContext,
  type SceneImagesInput,
  type SceneImagesResult,
} from './scene-illustrator';
import { StudioProjectService } from './studio-project.service';
import {
  orientationForFormat,
  type IllustrateMode,
  type IllustratedScene,
  type SceneImagesNotice,
} from './studio-scene-images';

export type { SceneImagesInput, SceneImagesResult } from './scene-illustrator';

export type StoryboardSceneInput = Partial<Omit<StoredScene, 'text'>> & { text: string };

export interface StoryboardInput {
  readonly scriptText?: string;
  readonly scenes?: ReadonlyArray<StoryboardSceneInput>;
  /** `false` keeps scenes without a still on the template background. */
  readonly illustrate?: boolean;
  /** Which scenes get a new still. Absent means `missing`. */
  readonly mode?: IllustrateMode;
  /** Visual style drawn into every scene image. Absent keeps the cinematic default. */
  readonly visualStyleId?: string | null;
  /** Kinds the planner may give scenes without one. Absent leaves them as stills. */
  readonly sceneKinds?: readonly SceneKind[];
}

export interface StoryboardResult {
  readonly scenes: IllustratedScene[];
  readonly notice: SceneImagesNotice | null;
  readonly generatedCount: number;
}

/** Splits the script into scenes, paints each one with the user's image key and saves `scenes.json`. */
@Injectable()
export class StudioStoryboardService {
  constructor(
    private readonly projects: StudioProjectService,
    @Optional()
    @Inject(ImageGenerationService)
    private readonly images: ImageGenerationService | null = null,
  ) {}

  async build(ownerId: number, projectId: string, input: StoryboardInput): Promise<StoryboardResult> {
    const context = await this.imageContext(ownerId, projectId, input.visualStyleId);
    const scriptText =
      input.scriptText ??
      (await this.projects.getArtifactText(ownerId, projectId, 'script.md')) ??
      '';
    const storyboard = this.storyboardFrom(input, scriptText);
    let scenes: IllustratedScene[] = planSceneKinds(
      storyboard.scenes.map((scene, index) => storedSceneOf({ ...(input.scenes?.[index] ?? {}), ...scene })),
      input.sceneKinds,
    );
    let notice: SceneImagesNotice | null = null;
    let generatedCount = 0;
    if (input.illustrate !== false) {
      ({ scenes, notice, generatedCount } = await illustrateScenes(
        this.images,
        ownerId,
        scenes,
        context,
        input.mode ?? 'missing',
      ));
    }
    await this.projects.upsertArtifact(ownerId, projectId, {
      readyKey: 'scenes.json',
      kind: 'json',
      textContent: JSON.stringify(scenes),
    });
    return { scenes, notice, generatedCount };
  }

  /** Variants for one scene. Does not touch `scenes.json`: the client picks one. */
  async sceneImages(ownerId: number, projectId: string, input: SceneImagesInput): Promise<SceneImagesResult> {
    const context = await this.imageContext(ownerId, projectId, input.visualStyleId);
    return sceneImageVariants(this.images, ownerId, input, context);
  }

  private async imageContext(
    ownerId: number,
    projectId: string,
    visualStyleId: string | null | undefined,
  ): Promise<ImageContext> {
    const detail = await this.projects.get(ownerId, projectId);
    return {
      topic: detail.project.brief?.trim() || detail.project.title,
      orientation: orientationForFormat(detail.project.formatId),
      visualStyle: visualStyleOrNull(visualStyleId),
    };
  }

  private storyboardFrom(input: StoryboardInput, scriptText: string): RenderStoryboard {
    try {
      return input.scenes && input.scenes.length > 0
        ? assertStoryboardInput(input.scenes)
        : buildStoryboard(scriptText);
    } catch (error) {
      if (error instanceof StoryboardRuleViolationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
  }
}
