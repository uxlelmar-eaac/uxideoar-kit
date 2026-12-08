import {
  Equals,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  PITCH_LIMIT,
  PREVIEW_TEXT_MAX,
  SPEED_MAX,
  SPEED_MIN,
  TIMBRE_LIMIT,
  VOICE_PROFILE_NAME_MAX,
} from '../domain/voice-profile';
import { IsNarrationVoiceRef } from './voice-ref.validator';

export class VoiceAdjustmentsDto {
  @IsOptional()
  @IsNumber()
  @Min(-PITCH_LIMIT)
  @Max(PITCH_LIMIT)
  pitchSemitones?: number;

  @IsOptional()
  @IsNumber()
  @Min(SPEED_MIN)
  @Max(SPEED_MAX)
  speed?: number;

  @IsOptional()
  @IsNumber()
  @Min(-TIMBRE_LIMIT)
  @Max(TIMBRE_LIMIT)
  timbreSemitones?: number;
}

export class CreateVoicePresetDto extends VoiceAdjustmentsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(VOICE_PROFILE_NAME_MAX)
  name!: string;

  /** Catalog voice or `lib:<id>` the new voice starts from. */
  @IsNarrationVoiceRef()
  fromVoiceId!: string;
}

export class CloneLocalVoiceDto extends VoiceAdjustmentsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(VOICE_PROFILE_NAME_MAX)
  name!: string;

  /** Audio of the user's library with the speaker's voice. */
  @IsInt()
  @Min(1)
  assetId!: number;

  /** Cloning someone's voice needs their permission; the API refuses without it. */
  @Equals(true, { message: 'voice_clone_consent_required' })
  consentConfirmed!: boolean;
}

export class UpdateVoiceProfileDto extends VoiceAdjustmentsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(VOICE_PROFILE_NAME_MAX)
  name?: string;
}

export class PreviewVoiceDto extends VoiceAdjustmentsDto {
  @IsNarrationVoiceRef()
  voiceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(PREVIEW_TEXT_MAX)
  text?: string;
}
