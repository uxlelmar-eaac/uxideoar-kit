import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { Sse } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { createReadStream } from 'node:fs';
import type { Response } from 'express';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { RenderJobService, type RenderActor } from '../application/render-job.service';
import { subtitleCuesOf } from '../application/render-subtitle-cues';
import type { SubtitleCue } from '../../../shared/subtitle-style';
import type { RenderJob } from '../domain/render-job.type';
import { RENDER_LOOK_IDS } from '../domain/render-job.type';
import { IsNarrationVoiceRef } from '../../voices/presentation/voice-ref.validator';
import { VISUAL_STYLE_IDS, type VisualStyleId } from '../domain/visual-style';
import { RENDER_TEMPLATES, type RenderTemplate } from '../domain/render-template';
import { RenderSceneDto } from './render-scene.dto';
import { RateLimit } from 'nestjs-rate-limiter';
import { RENDER_RATE_LIMIT } from '../../../common/security/costly-rate-limits';

/** Lo que deja el token: el rol se relee de la base en cada petición. */
interface SessionUser {
  readonly sub: number;
  readonly role: string;
}

const actorOf = (user?: SessionUser): RenderActor => ({
  // Sin usuario el guard ya habría cortado; el 0 nunca coincide con un dueño real.
  id: user?.sub ?? 0,
  role: user?.role ?? '',
});

/**
 * Body of `POST /render-jobs`. Only the three fields a client owns: the status,
 * the identifiers and the artifacts are decided by the system.
 */
export class CreateRenderJobDto {
  @IsString()
  @MinLength(1)
  templateId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20_000)
  scriptText!: string;

  @IsOptional()
  @IsBoolean()
  voiceEnabled?: boolean;

  @IsOptional()
  @IsNarrationVoiceRef()
  voiceId?: string;

  /** Imagen de audio de la biblioteca usada como música de fondo. */
  @IsOptional()
  @IsInt()
  @Min(1)
  musicAssetId?: number;

  /** Audio de la biblioteca usado como narración, en lugar de sintetizar. */
  @IsOptional()
  @IsInt()
  @Min(1)
  narrationAssetId?: number;

  /** Picture treatment. Unknown ids are rejected before they reach ffmpeg. */
  @IsOptional()
  @IsIn(RENDER_LOOK_IDS)
  lookId?: (typeof RENDER_LOOK_IDS)[number];

  /** Visual style. Unknown ids are rejected before they reach ffmpeg. */
  @IsOptional()
  @IsIn(VISUAL_STYLE_IDS)
  visualStyleId?: VisualStyleId;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RenderSceneDto)
  scenes?: RenderSceneDto[];

  /** Thematic style card (skill) that originated the job. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  styleId?: string;

  /** Voice and music workshop track: its stems and word timings drive the audio. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  audioTrackId?: string;

  /** Linked studio project. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  studioProjectId?: string;
}

@ApiTags('render')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@Controller('render-jobs')
export class RenderJobController {
  constructor(private readonly renderJobService: RenderJobService) {}

  @Post()
  @RateLimit(RENDER_RATE_LIMIT)
  @RequiresModule('studio')
  create(
    @Body() dto: CreateRenderJobDto,
    @CurrentUser() user: SessionUser,
  ): Promise<RenderJob> {
    return this.renderJobService.create(
      {
        organizationId: null,
        templateId: dto.templateId,
        scriptText: dto.scriptText,
        voiceEnabled: dto.voiceEnabled ?? false,
        voiceId: dto.voiceId ?? null,
        musicAssetId: dto.musicAssetId ?? null,
        narrationAssetId: dto.narrationAssetId ?? null,
        lookId: dto.lookId ?? null,
        visualStyleId: dto.visualStyleId ?? null,
        styleId: dto.styleId ?? null,
        studioProjectId: dto.studioProjectId ?? null,
        audioTrackId: dto.audioTrackId ?? null,
        scenes: dto.scenes,
      },
      actorOf(user),
    );
  }

  /** One page of the catalog: newest first, with a cursor to keep going. */
  @Get()
  @RequiresModule('renders')
  list(
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @CurrentUser() user?: SessionUser,
  ): Promise<{ jobs: RenderJob[]; nextCursor: string | null }> {
    const parsedLimit = limit === undefined ? undefined : Number(limit);
    return this.renderJobService.list(
      {
        limit: Number.isFinite(parsedLimit) ? (parsedLimit as number) : undefined,
        cursor,
      },
      actorOf(user),
    );
  }

  /** The catalog the client needs before it can create anything. Declared
   * before `:id` on purpose: otherwise the wildcard would swallow it. */
  @Get('templates')
  listTemplates(): readonly RenderTemplate[] {
    return RENDER_TEMPLATES;
  }

  @Get(':id')
  @RequiresModule('studio')
  findById(@Param('id') id: string, @CurrentUser() user: SessionUser): Promise<RenderJob> {
    return this.renderJobService.findById(id, actorOf(user));
  }

  /** Cancels a QUEUED or RUNNING job owned by the caller (ROOT: any). */
  @Post(':id/cancel')
  @RequiresModule('studio')
  cancel(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<RenderJob> {
    return this.renderJobService.cancel(id, actorOf(user));
  }

  /** Queues a FAILED or CANCELLED job again as a new job. */
  @Post(':id/retry')
  @RateLimit(RENDER_RATE_LIMIT)
  @RequiresModule('studio')
  retry(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<RenderJob> {
    return this.renderJobService.retry(id, actorOf(user));
  }

  /** Replaces SUBTITLES artifact text (no video re-encode). */
  @Put(':id/subtitles')
  @RequiresModule('studio')
  patchSubtitles(
    @Param('id') id: string,
    @Body() body: { srt?: string },
    @CurrentUser() user: SessionUser,
  ): Promise<{ ok: true }> {
    return this.renderJobService.patchSubtitles(
      id,
      body?.srt ?? '',
      actorOf(user),
    );
  }

  /** Burns current SRT onto the VIDEO artifact. */
  @Post(':id/reburn-subtitles')
  @RequiresModule('studio')
  reburnSubtitles(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<RenderJob> {
    return this.renderJobService.reburnSubtitles(id, actorOf(user));
  }

  /**
   * Streams one artifact. `Range` is honoured so the browser can seek inside a
   * video without downloading it whole.
   */
  /**
   * Live progress for one job, as server-sent events. The stream closes itself
   * when the job reaches a final state, so the client does not have to guess.
   */
  @Sse(':id/events')
  @RequiresModule('studio')
  async events(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<Observable<{ data: unknown }>> {
    // Ownership is checked before opening the stream: a foreign job is a 404.
    await this.renderJobService.findById(id, actorOf(user));

    return new Observable<{ data: unknown }>((subscriber) => {
      let timer: NodeJS.Timeout | null = null;
      const tick = async (): Promise<void> => {
        try {
          const job = await this.renderJobService.findById(id, actorOf(user));
          subscriber.next({
            data: {
              id: job.id,
              status: job.status,
              progress: job.progress,
              stage: job.stage,
              failureReason: job.failureReason,
            },
          });
          if (job.status === 'SUCCEEDED' || job.status === 'FAILED' || job.status === 'CANCELLED') {
            if (timer) clearInterval(timer);
            subscriber.complete();
          }
        } catch (error) {
          if (timer) clearInterval(timer);
          subscriber.error(error);
        }
      };
      void tick();
      timer = setInterval(() => void tick(), 1_000);
      return () => {
        if (timer) clearInterval(timer);
      };
    });
  }

  /** The cues the video burns, with word timings, for the subtitle preview. */
  @Get(':id/subtitle-cues')
  @RequiresModule('studio')
  async subtitleCues(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<SubtitleCue[]> {
    const artifact = await this.renderJobService.findArtifact(
      id,
      'SUBTITLES',
      actorOf(user),
    );
    return subtitleCuesOf(artifact.absolutePath);
  }

  @Get(':id/artifacts/:kind')
  @RequiresModule('studio')
  async download(
    @Param('id') id: string,
    @Param('kind') kind: string,
    @Headers('range') range: string | undefined,
    @Res({ passthrough: true }) response: Response,
    @CurrentUser() user?: SessionUser,
  ): Promise<StreamableFile> {
    const artifact = await this.renderJobService.findArtifact(id, kind, actorOf(user));
    const window = parseRange(range, artifact.byteSize);

    response.set({
      'Content-Type': artifact.contentType,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `inline; filename="${artifact.fileName}"`,
    });

    if (!window) {
      response.set({ 'Content-Length': String(artifact.byteSize) });
      return new StreamableFile(createReadStream(artifact.absolutePath));
    }

    response.status(206).set({
      'Content-Length': String(window.end - window.start + 1),
      'Content-Range': `bytes ${window.start}-${window.end}/${artifact.byteSize}`,
    });
    return new StreamableFile(
      createReadStream(artifact.absolutePath, { start: window.start, end: window.end }),
    );
  }
}

/** Reads `bytes=start-end`; ignores a malformed or unsatisfiable header. */
const parseRange = (
  header: string | undefined,
  byteSize: number,
): { start: number; end: number } | null => {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) {
    return null;
  }
  const [, rawStart, rawEnd] = match;
  const start = rawStart ? Number(rawStart) : 0;
  const end = rawEnd ? Math.min(Number(rawEnd), byteSize - 1) : byteSize - 1;
  return start >= 0 && end >= start ? { start, end } : null;
};
