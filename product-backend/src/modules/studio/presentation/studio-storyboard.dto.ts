import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { VISUAL_STYLE_IDS, type VisualStyleId } from '../../render/domain/visual-style';
import {
  SCENE_MOTIONS,
  SCENE_TEXT_POSITIONS,
  SCENE_TRANSITIONS,
  type SceneMotion,
  type SceneTextPosition,
  type SceneTransition,
} from '../../render/domain/render-storyboard';
import { SCENE_KINDS, type SceneKind } from '../../render/domain/scene-kind';
import {
  ILLUSTRATE_MODES,
  MAX_SCENE_IMAGE_VARIANTS,
  type IllustrateMode,
} from '../application/studio-scene-images';

export class StoryboardSceneDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @IsString()
  @MaxLength(600)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  imagePrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  action?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  backgroundId?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsInt({ each: true })
  history?: number[];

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

  /** What draws the scene in a rich render; the spec is checked against it on read. */
  @IsOptional()
  @IsIn(SCENE_KINDS)
  kind?: SceneKind;

  @IsOptional()
  @IsObject()
  spec?: Record<string, unknown>;
}

export class SceneImagesDto {
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  imagePrompt?: string;

  @IsOptional()
  @IsIn(VISUAL_STYLE_IDS)
  visualStyleId?: VisualStyleId;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_SCENE_IMAGE_VARIANTS)
  count?: number;
}

export class StoryboardDto {
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  scriptText?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => StoryboardSceneDto)
  scenes?: StoryboardSceneDto[];

  @IsOptional()
  @IsBoolean()
  illustrate?: boolean;

  /** `missing` paints scenes without a still; `all` repaints every scene. */
  @IsOptional()
  @IsIn(ILLUSTRATE_MODES)
  mode?: IllustrateMode;

  /** Visual style drawn into every scene image. */
  @IsOptional()
  @IsIn(VISUAL_STYLE_IDS)
  visualStyleId?: VisualStyleId;

  /** Kinds the planner may give scenes without one (the style card's `defaultSceneKinds`). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SCENE_KINDS.length)
  @IsIn(SCENE_KINDS, { each: true })
  sceneKinds?: SceneKind[];
}
