import { Inject, Injectable, Optional } from '@nestjs/common';
import { ImageGenerationService } from '../../ai/application/image-generation.service';
import { visualStyleOrNull } from '../../render/domain/visual-style';
import {
  illustrateScenes,
  sceneImageVariants,
  type ImageContext,
  type SceneImagesInput,
  type SceneImagesResult,
} from '../../studio/application/scene-illustrator';
import {
  orientationForFormat,
  type IllustrateMode,
  type SceneImagesNotice,
} from '../../studio/application/studio-scene-images';
import { parseStoryboardScenes } from '../domain/storyboard';
import type { StoryboardDetailView } from './storyboard.view';
import { StoryboardVersionsService } from './storyboard-versions.service';
import { StoryboardsService } from './storyboards.service';

export interface IllustrateStoryboardResult {
  storyboard: StoryboardDetailView;
  notice: SceneImagesNotice | null;
  generatedCount: number;
}

/** Scene images of a storyboard: paint the missing ones or all, and variants for one scene. */
@Injectable()
export class StoryboardImagesService {
  constructor(
    private readonly storyboards: StoryboardsService,
    private readonly versions: StoryboardVersionsService,
    @Optional()
    @Inject(ImageGenerationService)
    private readonly images: ImageGenerationService | null = null,
  ) {}

  async illustrate(
    ownerId: number,
    storyboardId: string,
    mode: IllustrateMode,
  ): Promise<IllustrateStoryboardResult> {
    const row = await this.storyboards.requireOwned(ownerId, storyboardId);
    const context = await this.context(ownerId, storyboardId, null);
    if (mode === 'all')
      await this.versions.snapshot(storyboardId, {
        origin: 'illustrate',
        label: 'Antes de regenerar todas',
      });
    const result = await illustrateScenes(
      this.images,
      ownerId,
      parseStoryboardScenes(row.scenes),
      context,
      mode,
    );
    if (result.generatedCount > 0)
      await this.storyboards.saveScenes(ownerId, storyboardId, result.scenes);
    return {
      storyboard: await this.storyboards.get(ownerId, storyboardId),
      notice: result.notice,
      generatedCount: result.generatedCount,
    };
  }

  /** Variants for one scene; the scenes are not touched, the editor picks one. */
  async sceneImages(
    ownerId: number,
    storyboardId: string,
    input: SceneImagesInput,
  ): Promise<SceneImagesResult> {
    const context = await this.context(
      ownerId,
      storyboardId,
      input.visualStyleId ?? null,
    );
    return sceneImageVariants(this.images, ownerId, input, context);
  }

  private async context(
    ownerId: number,
    storyboardId: string,
    visualStyleId: string | null,
  ): Promise<ImageContext> {
    const storyboard = await this.storyboards.get(ownerId, storyboardId);
    return {
      topic: storyboard.script?.title ?? storyboard.title,
      orientation: orientationForFormat(storyboard.formatId),
      visualStyle: visualStyleOrNull(visualStyleId ?? storyboard.visualStyleId),
    };
  }
}
