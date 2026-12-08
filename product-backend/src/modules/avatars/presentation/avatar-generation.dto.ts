import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { SET_TEMPLATE_IDS } from '../domain/avatar-shot-catalog';
import {
  AVATAR_DESCRIPTION_MAX,
  AVATAR_KINDS,
  CUSTOM_SHOT_PROMPT_MAX,
  SHOT_NOTE_MAX,
} from '../domain/avatar.rules';

export class CandidatesDto {
  @IsOptional()
  @IsBoolean()
  fromPhotos?: boolean;
}

export class AnchorDto {
  @IsUUID()
  shotId!: string;
}

export class SetPlanDto {
  @IsOptional()
  @IsIn(SET_TEMPLATE_IDS)
  templateId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  add?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  remove?: string[];
}

export class AddShotDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  slot?: string;

  @IsOptional()
  @IsString()
  @MaxLength(CUSTOM_SHOT_PROMPT_MAX)
  prompt?: string;
}

export class RegenerateDto {
  @IsOptional()
  @IsString()
  @MaxLength(SHOT_NOTE_MAX)
  note?: string;
}

export class EnhanceDescriptionDto {
  @IsIn(AVATAR_KINDS)
  kind!: string;

  @IsString()
  @MaxLength(AVATAR_DESCRIPTION_MAX)
  description!: string;
}
