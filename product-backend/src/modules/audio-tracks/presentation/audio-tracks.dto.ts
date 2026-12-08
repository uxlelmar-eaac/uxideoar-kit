import { Type } from 'class-transformer';
import {
  IsArray,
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
} from 'class-validator';
import { AUDIO_ENGINES } from '../domain/audio-track';

export class CreateAudioTrackDto {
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
  projectId?: string;
}

/** Shapes (voice settings, mix, plan, blocks) are validated by the domain rules in the service. */
export class UpdateAudioTrackDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsIn(AUDIO_ENGINES)
  engine?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  voiceId?: string | null;

  @IsOptional()
  @IsObject()
  voiceSettings?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  mix?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  musicPlan?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(1)
  musicAssetId?: number | null;

  @IsOptional()
  @IsArray()
  // Without it, implicit conversion turns each block object into `[]` (see createValidationPipe).
  @Type(() => Object)
  blocks?: unknown[];
}

export class AudioCueDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  blockId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  prompt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600_000)
  offsetMs?: number;

  @IsOptional()
  @IsInt()
  @Min(500)
  @Max(22_000)
  durationMs?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  gain?: number;
}

export class SaveAudioVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

export class LinkAudioTrackProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  projectId!: string;
}
