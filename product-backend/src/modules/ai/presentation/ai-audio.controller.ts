import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { RateLimit } from 'nestjs-rate-limiter';
import { STUDIO_AI_RATE_LIMIT } from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import type { AssetView } from '../../assets/application/asset.service';
import { StructuredAuditLogger } from '../../audit/infrastructure/structured-audit-logger.service';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { AudioGenerationService } from '../application/audio-generation.service';
import {
  CLONE_MAX_SAMPLES,
  MUSIC_MAX_SECONDS,
  MUSIC_MIN_SECONDS,
  MUSIC_PROMPT_MAX_CHARS,
  NARRATION_MAX_CHARS,
  VOICE_DESCRIPTION_MAX_CHARS,
  VOICE_DESCRIPTION_MIN_CHARS,
  VOICE_NAME_MAX_CHARS,
  type ProviderVoice,
} from '../domain/audio-generation';

class NarrationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  voiceId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(NARRATION_MAX_CHARS)
  text!: string;
}

class MusicDto {
  @IsString()
  @MinLength(3)
  @MaxLength(MUSIC_PROMPT_MAX_CHARS)
  prompt!: string;

  @IsInt()
  @Min(MUSIC_MIN_SECONDS)
  @Max(MUSIC_MAX_SECONDS)
  seconds!: number;

  @IsOptional()
  @IsBoolean()
  instrumental?: boolean;
}

export class CloneVoiceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(VOICE_NAME_MAX_CHARS)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CLONE_MAX_SAMPLES)
  @IsInt({ each: true })
  assetIds!: number[];

  /** Cloning someone's voice needs their permission; the API refuses without it. */
  @Equals(true, { message: 'voice_clone_consent_required' })
  consentConfirmed!: boolean;
}

class DesignVoiceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(VOICE_NAME_MAX_CHARS)
  name!: string;

  @IsString()
  @MinLength(VOICE_DESCRIPTION_MIN_CHARS)
  @MaxLength(VOICE_DESCRIPTION_MAX_CHARS)
  description!: string;
}

@ApiTags('ai')
@Controller('ai/audio')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class AiAudioController {
  constructor(
    private readonly audio: AudioGenerationService,
    private readonly audit: StructuredAuditLogger,
  ) {}

  @Get('voices')
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Voices available with the user ElevenLabs key' })
  voices(@CurrentUser('sub') userId: number): Promise<ProviderVoice[]> {
    return this.audio.voices(userId);
  }

  @Post('narration')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Narrate a text with a voice and store the audio' })
  narrate(@CurrentUser('sub') userId: number, @Body() dto: NarrationDto): Promise<AssetView> {
    return this.audio.narrate(userId, dto.voiceId, dto.text);
  }

  @Post('music')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('assets')
  @ApiOperation({ summary: 'Compose a music track and store it' })
  music(@CurrentUser('sub') userId: number, @Body() dto: MusicDto): Promise<AssetView> {
    return this.audio.composeMusic(userId, dto.prompt, dto.seconds, dto.instrumental ?? true);
  }

  @Post('voices/clone')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Clone a voice from audio clips in the user library' })
  async clone(@CurrentUser('sub') userId: number, @Body() dto: CloneVoiceDto): Promise<{ voiceId: string }> {
    const cloned = await this.audio.cloneVoice(userId, dto.name, dto.assetIds);
    // Proof of who confirmed the speaker's permission, and when.
    this.audit.emit({
      level: 'INFO',
      action: 'ai.voice_clone',
      result: 'SUCCESS',
      message: 'Voice cloned with confirmed speaker consent',
      actorUserId: userId,
      module: 'ai',
      context: { voiceId: cloned.voiceId, name: dto.name, sampleAssetIds: dto.assetIds, consentConfirmed: true },
    });
    return cloned;
  }

  @Post('voices/design')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('ai')
  @ApiOperation({ summary: 'Design a new voice from a description' })
  design(@CurrentUser('sub') userId: number, @Body() dto: DesignVoiceDto): Promise<{ voiceId: string }> {
    return this.audio.designVoice(userId, dto.name, dto.description);
  }
}
