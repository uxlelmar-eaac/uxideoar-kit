import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
  SCENE_MOTIONS,
  SCENE_TEXT_POSITIONS,
  SCENE_TRANSITIONS,
  type SceneMotion,
  type SceneTextPosition,
  type SceneTransition,
} from '../domain/render-storyboard';
import { SCENE_KINDS, type SceneKind } from '../domain/scene-kind';

/** One scene as the client proposes it; the service validates the whole list. */
export class RenderSceneDto {
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  text!: string;

  @IsOptional()
  @IsInt()
  backgroundId?: number | null;

  /** What the still shows; animated renders describe the clip with it. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  imagePrompt?: string;

  /** What moves during the scene, for animated renders. */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  action?: string;

  /** Hold this scene for this many seconds. Absent means split by text. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  durationSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4000)
  voicePauseMs?: number;

  @IsOptional()
  @IsIn(SCENE_MOTIONS)
  motion?: SceneMotion;

  @IsOptional()
  @IsIn(SCENE_TRANSITIONS)
  transition?: SceneTransition;

  @IsOptional()
  @IsIn(SCENE_TEXT_POSITIONS)
  textPosition?: SceneTextPosition;

  /** What draws the scene in a rich render; absent is a still. */
  @IsOptional()
  @IsIn(SCENE_KINDS)
  kind?: SceneKind;

  /** What the kind's engine needs; the service checks it against the kind. */
  @IsOptional()
  @IsObject()
  spec?: Record<string, unknown>;
}
