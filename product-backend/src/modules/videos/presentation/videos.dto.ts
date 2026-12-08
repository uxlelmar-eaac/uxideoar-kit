import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
  ValidateIf,
} from 'class-validator';
import {
  CAPTION_FONTS,
  LOGO_POSITIONS,
} from '../../render/domain/render-finish';
import { IsNarrationVoiceRef } from '../../voices/presentation/voice-ref.validator';
import { PUBLISH_PLATFORMS } from '../domain/video';

export class CreateVideoDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string;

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
  presenterId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  avatarId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  storyboardId?: string;
}

export class ImportVideoDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  projectId!: string;
}

/** Shapes (quality, caption style, cover, publish) are validated by the domain rules in the service. */
export class UpdateVideoDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  projectId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  scriptId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  audioTrackId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  brandKitId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  presenterId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  avatarId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  storyboardId?: string | null;

  @IsOptional()
  @IsArray()
  formats?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  lookId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  visualStyleId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  voiceId?: string | null;

  @IsOptional()
  @IsObject()
  quality?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  captionStyle?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  cover?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  animation?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  publish?: Record<string, unknown>;
}

export class RenderVideoDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  formats?: string[];
}

export class VideoCutDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3_600_000)
  startMs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3_600_000)
  endMs?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  formatId?: string;
}

export class GeneratePublishDto {
  @IsIn(PUBLISH_PLATFORMS)
  platform!: (typeof PUBLISH_PLATFORMS)[number];
}

export class GenerateCoverDto {
  @IsOptional()
  @IsString()
  @MaxLength(600)
  prompt?: string;
}

export class BrandKitDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  logoAssetId?: number | null;

  @IsOptional()
  @IsIn(LOGO_POSITIONS)
  logoPosition?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(1)
  logoOpacity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.05)
  @Max(0.4)
  logoScale?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  introAssetId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  outroAssetId?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^#[0-9a-fA-F]{6}$/)
  primaryColor?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^#[0-9a-fA-F]{6}$/)
  accentColor?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(CAPTION_FONTS)
  fontFamily?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsNarrationVoiceRef()
  defaultVoiceId?: string | null;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
