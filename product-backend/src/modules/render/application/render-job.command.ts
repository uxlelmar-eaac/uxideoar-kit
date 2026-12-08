import { BadRequestException } from '@nestjs/common';
import { RenderJobRuleViolationError } from '../domain/render-job.rules';
import type { RenderJobSource } from '../domain/render-job.type';
import {
  StoryboardRuleViolationError,
  assertStoryboardInput,
  type RenderScene,
  type RenderSceneInput,
} from '../domain/render-storyboard';

/** What a client may ask for. Status and artifacts are the system's business. */
export interface CreateRenderJobCommand {
  readonly organizationId: string | null;
  readonly templateId: string;
  readonly scriptText: string;
  readonly voiceEnabled: boolean;
  readonly voiceId?: string | null;
  /** Opcional: sin música, el video sale solo con narración. */
  readonly musicAssetId?: number | null;
  /** Audio de la biblioteca. Si viene, la fracción del motor no sintetiza. */
  readonly narrationAssetId?: number | null;
  /** Picture treatment. Absent keeps the plain look. */
  readonly lookId?: string | null;
  /** Visual style. Absent keeps the look's own colour. */
  readonly visualStyleId?: string | null;
  /** Thematic style card (skill). */
  readonly styleId?: string | null;
  /** Studio project that enqueued the render. */
  readonly studioProjectId?: string | null;
  /** Workshop track: its stems and word timings replace voice, narration and music. */
  readonly audioTrackId?: string | null;
  /** Escenas propuestas por el cliente; si faltan se derivan del guion. */
  readonly scenes?: ReadonlyArray<RenderSceneInput>;
  /** Workshop video and cut that enqueued the render. */
  readonly videoId?: string | null;
  readonly cutId?: string | null;
  /** Finishing options, already validated by the caller. */
  readonly finish?: Pick<
    RenderJobSource,
    'quality' | 'captionStyle' | 'brand' | 'cover' | 'clipRange' | 'animation'
  >;
}

export const toHttpError = (error: unknown): unknown => {
  if (error instanceof RenderJobRuleViolationError) {
    return new BadRequestException({ code: error.code, message: error.detail });
  }
  if (error instanceof StoryboardRuleViolationError) {
    return new BadRequestException({ code: error.code, message: error.message });
  }
  return error;
};

/** Normalizes the client storyboard once, so the worker never re-validates. */
export const scenesOf = (
  command: CreateRenderJobCommand,
): readonly RenderScene[] | undefined => {
  if (!command.scenes || command.scenes.length === 0) {
    return undefined;
  }
  return assertStoryboardInput(command.scenes).scenes;
};
