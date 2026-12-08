import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { SUBTITLE_STYLE_NAME_MAX } from '../domain/subtitle-style.view';

/** Create and edit share one body; the style JSON is validated by the shared schema. */
export class SubtitleStyleDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(SUBTITLE_STYLE_NAME_MAX)
  name?: string;

  @IsOptional()
  @IsObject()
  style?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class KitSubtitleStyleDto {
  @ValidateIf((_, value) => value !== null)
  @IsString()
  styleId!: string | null;
}
