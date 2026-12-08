import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { SET_TEMPLATE_IDS } from '../domain/avatar-shot-catalog';
import {
  AVATAR_DESCRIPTION_MAX,
  AVATAR_FRAMINGS,
  AVATAR_KINDS,
  AVATAR_NAME_MAX,
  AVATAR_STYLE_PRESETS,
} from '../domain/avatar.rules';

/** Create and edit share one body; `null` clears an optional field. */
export class AvatarDto {
  @IsOptional()
  @IsString()
  @MaxLength(AVATAR_NAME_MAX)
  name?: string;

  @IsOptional()
  @IsIn(AVATAR_KINDS)
  kind?: string;

  @IsOptional()
  @IsIn(AVATAR_FRAMINGS)
  framing?: string;

  @IsOptional()
  @IsString()
  @MaxLength(AVATAR_DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(AVATAR_STYLE_PRESETS)
  stylePreset?: string | null;

  @IsOptional()
  @IsBoolean()
  styleFromBrand?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(64)
  projectId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  anchorSlot?: string;

  @IsOptional()
  @IsIn(SET_TEMPLATE_IDS)
  templateId?: string;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(64)
  folderId?: string | null;
}
