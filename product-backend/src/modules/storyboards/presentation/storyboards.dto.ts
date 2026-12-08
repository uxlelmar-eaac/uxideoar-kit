import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RENDER_LOOK_IDS } from '../../render/domain/render-job.type';
import { VISUAL_STYLE_IDS } from '../../render/domain/visual-style';
import {
  ILLUSTRATE_MODES,
  type IllustrateMode,
} from '../../studio/application/studio-scene-images';
import { StoryboardSceneDto } from '../../studio/presentation/studio-storyboard.dto';
import { MAX_STORYBOARD_SCENES } from '../domain/storyboard';

export class CreateStoryboardDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  scriptId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  audioTrackId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string;
}

/** `null` clears the style, the look or the narration track. */
export class UpdateStoryboardDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  formatId?: string;

  @IsOptional()
  @IsIn(VISUAL_STYLE_IDS)
  visualStyleId?: string | null;

  @IsOptional()
  @IsIn(RENDER_LOOK_IDS)
  lookId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  audioTrackId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STORYBOARD_SCENES)
  @ValidateNested({ each: true })
  @Type(() => StoryboardSceneDto)
  scenes?: StoryboardSceneDto[];
}

export class IllustrateStoryboardDto {
  @IsOptional()
  @IsIn(ILLUSTRATE_MODES)
  mode?: IllustrateMode;
}

export class LinkStoryboardProjectDto {
  @IsString()
  @MaxLength(64)
  projectId!: string;
}

export class SaveStoryboardVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;
}
