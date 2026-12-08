import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { ScriptDraftService } from '../application/script-draft.service';
import {
  MAX_DURATION_SECONDS,
  MAX_RESEARCH_LENGTH,
  MAX_TOPIC_LENGTH,
  MIN_DURATION_SECONDS,
  MIN_TOPIC_LENGTH,
  type ScriptDraft,
  type ScriptDraftTone,
} from '../domain/script-draft';
import { RateLimit } from 'nestjs-rate-limiter';
import { SCRIPT_RATE_LIMIT } from '../../../common/security/costly-rate-limits';

/** Body of `POST /render-jobs/scripts`: a topic, and how long the video is. */
export class DraftScriptDto {
  @IsString()
  @Length(MIN_TOPIC_LENGTH, MAX_TOPIC_LENGTH, {
    message: `El tema debe tener entre ${MIN_TOPIC_LENGTH} y ${MAX_TOPIC_LENGTH} caracteres.`,
  })
  readonly topic!: string;

  @IsOptional()
  @IsIn(['didactico', 'cercano', 'directo'], {
    message: 'Tono inválido: usa didactico, cercano o directo.',
  })
  readonly tone?: ScriptDraftTone;

  @IsOptional()
  @IsInt()
  @Min(MIN_DURATION_SECONDS, {
    message: `La duración mínima es ${MIN_DURATION_SECONDS} segundos.`,
  })
  @Max(MAX_DURATION_SECONDS, {
    message: `La duración máxima es ${MAX_DURATION_SECONDS} segundos.`,
  })
  readonly durationSeconds?: number;

  @IsOptional()
  @IsString()
  @Length(2, 64)
  readonly styleId?: string;

  /** Research from another project or an uploaded file; skips a new research. */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_RESEARCH_LENGTH, {
    message: `La investigación no puede pasar de ${MAX_RESEARCH_LENGTH} caracteres.`,
  })
  readonly research?: string;

  /** Studio project whose niche, template and own sources shape the script. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly projectId?: string;
}

/**
 * Script drafting for the studio. Same module as creating a render: whoever
 * can produce a video can also produce its script.
 */
@ApiTags('render')
@Controller('render-jobs')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class ScriptDraftController {
  constructor(private readonly scriptDraftService: ScriptDraftService) {}

  @Post('scripts/angles')
  @RateLimit(SCRIPT_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Draft three hooks for the same topic' })
  angles(
    @Body() dto: DraftScriptDto,
    @CurrentUser('sub') userId?: number,
  ): Promise<{ angles: readonly [string, string, string] }> {
    return this.scriptDraftService.angles(dto, userId ? { id: userId } : undefined);
  }

  @Post('scripts')
  @RateLimit(SCRIPT_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Draft a narrated script from a topic' })
  draft(
    @Body() dto: DraftScriptDto,
    @CurrentUser('sub') userId?: number,
  ): Promise<ScriptDraft> {
    return this.scriptDraftService.draft(dto, userId ? { id: userId } : undefined);
  }
}
