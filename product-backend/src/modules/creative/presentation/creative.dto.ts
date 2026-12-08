import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { VERTICAL_IDS } from '../domain/verticals';

export class CreativeProfileDto {
  @IsIn(VERTICAL_IDS)
  vertical!: string;
}

/** `null` clears a field; a missing field is left as it is. */
export class ProjectCreativeDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(VERTICAL_IDS)
  vertical?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(64)
  templateId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(64)
  presenterId?: string | null;
}

export class PresenterDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(['edge', 'elevenlabs'])
  voiceProvider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  voiceId?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  portraitAssetId?: number | null;

  @IsOptional()
  @IsBoolean()
  consentConfirmed?: boolean;
}

export class RewriteSceneDto {
  @IsInt()
  @Min(0)
  @Max(199)
  index!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  instruction?: string;
}
