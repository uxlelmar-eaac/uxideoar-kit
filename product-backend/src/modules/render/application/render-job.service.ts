import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AudioTrackSource } from './audio-track-source';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createQueuedRenderJob } from '../domain/render-job.rules';
import {
  RENDER_ARTIFACT_KIND,
  RENDER_JOB_STATUS,
  type RenderJob,
} from '../domain/render-job.type';
import { findRenderTemplate } from '../domain/render-template';
import { defaultAnimation } from '../domain/scene-animation';
import {
  subtitlesBurn,
  type RenderSubtitles,
} from '../domain/render-subtitles';
import { VideoGenerationService } from '../../ai/application/video-generation.service';
import { JobProcessRegistry } from '../infrastructure/process-runner';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { assertWithinRenderQuota } from './render-quota';
import { scenesOf, toHttpError, type CreateRenderJobCommand } from './render-job.command';
import { planRichScenes } from './rich-scene-plan';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import { withoutCitations } from '../domain/studio-render-defaults';
import { StudioRenderDefaults } from './studio-render-defaults.service';

export type { CreateRenderJobCommand } from './render-job.command';
import { RenderVideoLayers } from './render-video-layers';
import { wordsFromSubtitles } from '../../audio-tracks/domain/captions';
import { contentTypeForArtifact } from '../infrastructure/render-workspace';
import { ensureRenderArtifactLocal } from '../infrastructure/render-object-storage';

/** What the controller needs to stream one artifact. */
export interface DeliverableArtifact {
  readonly absolutePath: string;
  readonly contentType: string;
  readonly fileName: string;
  readonly byteSize: number;
}

/** Who is asking: the owner sees their own work; ROOT sees everything. */
export interface RenderActor {
  readonly id: number;
  readonly role: string;
}

const isPrivileged = (actor: RenderActor): boolean => actor.role === 'ROOT';

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 50;

@Injectable()
export class RenderJobService {
  constructor(
    private readonly repository: RenderJobRepository,
    private readonly processRegistry: JobProcessRegistry,
    @Optional() @Inject(AudioTrackSource) private readonly audioTracks: AudioTrackSource | null = null,
    @Optional() @Inject(VideoGenerationService) private readonly videoProviders: VideoGenerationService | null = null,
    @Optional() @Inject(StyleCatalogService) private readonly styles: StyleCatalogService | null = null,
    @Optional() @Inject(StudioRenderDefaults) private readonly studioDefaults: StudioRenderDefaults | null = null,
    @Optional() @Inject(RenderVideoLayers) private readonly videoLayers: RenderVideoLayers | null = null,
  ) {}

  /** Creates the job already queued: the worker picks it up, this call never renders. */
  async create(requested: CreateRenderJobCommand, actor: RenderActor): Promise<RenderJob> {
    const command = this.studioDefaults
      ? await this.studioDefaults.apply(requested, actor.id)
      : withoutCitations(requested);
    // The catalog decides what can be rendered: an unknown id fails here, not
    // minutes later inside the worker.
    if (findRenderTemplate(command.templateId) === null) {
      throw new BadRequestException({
        code: 'UNKNOWN_TEMPLATE',
        message: `Unknown render template: ${command.templateId}`,
      });
    }
    await this.assertQuota(command.scriptText, actor.id);
    const job = await this.draft(command, actor);
    return this.repository.create(job, actor.id);
  }

  /** The job `create` would queue, built but not stored (scene clip prefetch). */
  async draft(command: CreateRenderJobCommand, actor: RenderActor): Promise<RenderJob> {
    if (findRenderTemplate(command.templateId) === null) {
      throw new BadRequestException({
        code: 'UNKNOWN_TEMPLATE',
        message: `Unknown render template: ${command.templateId}`,
      });
    }
    const audio =
      command.audioTrackId && this.audioTracks ? await this.audioTracks.resolve(actor.id, command.audioTrackId) : {};
    // The video's own choice, or the default for what the owner has connected.
    const animation =
      command.finish?.animation ??
      defaultAnimation((await this.videoProviders?.providers(actor.id).catch(() => [])) ?? []);
    try {
      const scenes = scenesOf(command);
      const job = createQueuedRenderJob({
        id: randomUUID(),
        organizationId: command.organizationId,
        scenes,
        styleId: command.styleId ?? null,
        studioProjectId: command.studioProjectId ?? null,
        videoId: command.videoId ?? null,
        cutId: command.cutId ?? null,
        source: {
          templateId: command.templateId,
          scriptText: command.scriptText,
          voiceEnabled: command.voiceEnabled,
          voiceId: command.voiceId ?? null,
          musicAssetId: command.musicAssetId ?? null,
          narrationAssetId: command.narrationAssetId ?? null,
          lookId: command.lookId ?? null,
          visualStyleId: command.visualStyleId ?? null,
          ...audio,
          ...command.finish,
          animation,
        },
        nowIso: new Date().toISOString(),
      });
      const kindsOf = (styleId: string) =>
        this.styles?.getCard(styleId, actor.id).then((card) => card.defaults.defaultSceneKinds) ?? Promise.resolve(undefined);
      return { ...job, ownerId: actor.id, scenes: await planRichScenes(job, kindsOf) };
    } catch (error) {
      throw toHttpError(error);
    }
  }

  private async assertQuota(scriptText: string, ownerId: number): Promise<void> {
    const openJobs = await this.repository.countOpen(ownerId);
    assertWithinRenderQuota({ openJobs, scriptText });
  }

  /**
   * One page of the catalog. The limit is clamped here, not in the controller,
   * so every consumer gets the same guarantee.
   */
  async list(
    options: { limit?: number; cursor?: string; videoScope?: string | null },
    actor: RenderActor,
  ): Promise<{ jobs: RenderJob[]; nextCursor: string | null }> {
    const requested = options.limit ?? DEFAULT_LIST_LIMIT;
    const limit = Math.min(Math.max(Math.trunc(requested), 1), MAX_LIST_LIMIT);
    return this.repository.listRecent({
      limit,
      cursor: options.cursor,
      ownerScope: isPrivileged(actor) ? undefined : actor.id,
      videoScope: options.videoScope,
    });
  }

  async findById(id: string, actor: RenderActor): Promise<RenderJob> {
    const job = await this.repository.findById(
      id,
      isPrivileged(actor) ? undefined : actor.id,
    );
    if (!job) {
      throw new NotFoundException(`Render job ${id} not found`);
    }
    return job;
  }

  /**
   * Marks an open job cancelled. QUEUED stops before the worker claims it;
   * RUNNING also hard-kills the active ffmpeg/TTS child via JobProcessRegistry.
   */
  async cancel(id: string, actor: RenderActor): Promise<RenderJob> {
    const job = await this.findById(id, actor);
    if (
      job.status !== RENDER_JOB_STATUS.QUEUED &&
      job.status !== RENDER_JOB_STATUS.RUNNING
    ) {
      throw new ConflictException({
        code: 'RENDER_JOB_NOT_CANCELLABLE',
        message: `Render job ${id} is ${job.status} and cannot be cancelled`,
      });
    }
    const cancelled = await this.repository.markCancelled(id);
    if (!cancelled) {
      throw new ConflictException({
        code: 'RENDER_JOB_CANCEL_RACE',
        message: `Render job ${id} could not be cancelled (status changed)`,
      });
    }
    this.processRegistry.abort(id);
    return this.findById(id, actor);
  }

  /**
   * Queues a FAILED or CANCELLED job again as a new job with the same source,
   * scenes, style and project. The original stays in the catalog as it ended.
   */
  async retry(id: string, actor: RenderActor): Promise<RenderJob> {
    const job = await this.findById(id, actor);
    if (
      job.status !== RENDER_JOB_STATUS.FAILED &&
      job.status !== RENDER_JOB_STATUS.CANCELLED
    ) {
      throw new ConflictException({
        code: 'RENDER_JOB_NOT_RETRYABLE',
        message: `Render job ${id} is ${job.status} and cannot be retried`,
      });
    }
    const ownerId = job.ownerId ?? actor.id;
    await this.assertQuota(job.source.scriptText, ownerId);
    const copy = createQueuedRenderJob({
      id: randomUUID(),
      organizationId: job.organizationId,
      source: job.source,
      scenes: job.scenes ?? undefined,
      styleId: job.styleId,
      studioProjectId: job.studioProjectId,
      videoId: job.videoId,
      cutId: job.cutId,
      nowIso: new Date().toISOString(),
    });
    return this.repository.create(copy, ownerId);
  }

  /**
   * Overwrites the SUBTITLES artifact on disk (edit without re-encoding).
   */
  async patchSubtitles(
    id: string,
    srt: string,
    actor: RenderActor,
  ): Promise<{ ok: true }> {
    const trimmed = srt.trim();
    if (!trimmed || trimmed.length > 200_000) {
      throw new BadRequestException({
        code: 'INVALID_SUBTITLES',
        message: 'Subtitles must be a non-empty SubRip document under 200KB',
      });
    }
    const deliverable = await this.findArtifact(
      id,
      RENDER_ARTIFACT_KIND.SUBTITLES,
      actor,
    );
    await writeFile(deliverable.absolutePath, `${trimmed}\n`, 'utf8');
    return { ok: true };
  }

  /**
   * Edited subtitles, style or ranges: jobs with a clean base repeat only the
   * final subtitle pass; older jobs with burned captions re-render once.
   */
  async reburnSubtitles(id: string, actor: RenderActor): Promise<RenderJob> {
    const job = await this.findById(id, actor);
    if (job.status !== RENDER_JOB_STATUS.SUCCEEDED) {
      throw new ConflictException({
        code: 'RENDER_JOB_NOT_READY',
        message: `Render job ${id} must be SUCCEEDED to reburn subtitles`,
      });
    }
    const video = await this.findArtifact(id, RENDER_ARTIFACT_KIND.VIDEO, actor);
    if (await this.layers.reburnFromBase(id, video.absolutePath))
      return this.findById(id, actor);
    return subtitlesBurn(job.source.captionStyle)
      ? this.rerenderWithCaptions(job, actor)
      : job;
  }

  /** Stores other resolved subtitles on a finished job and burns them. */
  async applySubtitles(
    id: string,
    subtitles: RenderSubtitles,
    actor: RenderActor,
  ): Promise<RenderJob> {
    await this.findById(id, actor);
    await this.repository.updateSubtitles(id, subtitles);
    return this.reburnSubtitles(id, actor);
  }

  private get layers(): RenderVideoLayers {
    return this.videoLayers ?? new RenderVideoLayers(this.repository);
  }

  /** A copy of the job whose captions are the cues of its edited SRT. */
  private async rerenderWithCaptions(
    job: RenderJob,
    actor: RenderActor,
  ): Promise<RenderJob> {
    const subs = await this.findArtifact(
      job.id,
      RENDER_ARTIFACT_KIND.SUBTITLES,
      actor,
    );
    const srt = await readFile(subs.absolutePath, 'utf8');
    const captions = wordsFromSubtitles(srt, true);
    if (captions.length === 0)
      throw new BadRequestException({
        code: 'INVALID_SUBTITLES',
        message: 'Sin texto con tiempos.',
      });
    const ownerId = job.ownerId ?? actor.id;
    await this.assertQuota(job.source.scriptText, ownerId);
    const copy = createQueuedRenderJob({
      id: randomUUID(),
      organizationId: job.organizationId,
      source: { ...job.source, captions },
      scenes: job.scenes ?? undefined,
      styleId: job.styleId,
      studioProjectId: job.studioProjectId,
      videoId: job.videoId,
      cutId: job.cutId,
      nowIso: new Date().toISOString(),
    });
    const created = await this.repository.create(copy, ownerId);
    await this.repository.moveStudioDelivery(job.id, created.id);
    await this.layers.carryOver(job.id, created.id);
    return created;
  }

  /** Locates one artifact on disk, refusing kinds or paths it must not serve. */
  async findArtifact(
    id: string,
    kind: string,
    actor: RenderActor,
  ): Promise<DeliverableArtifact> {
    const job = await this.findById(id, actor);
    const artifact = job.artifacts.find((candidate) => candidate.kind === kind);
    if (!artifact) {
      throw new NotFoundException(`Render job ${id} has no ${kind} artifact`);
    }
    const absolutePath = await ensureRenderArtifactLocal(job.id, artifact.relativePath);
    // Size from disk: an edited SRT may no longer match the size stored at render time.
    const onDisk = absolutePath ? await stat(absolutePath).catch(() => null) : null;
    if (!absolutePath || !onDisk) {
      throw new NotFoundException({
        code: 'RENDER_ARTIFACT_EXPIRED',
        message: `Render job ${id} artifact ${kind} is no longer stored`,
      });
    }
    return {
      absolutePath,
      contentType: contentTypeForArtifact(kind),
      fileName: artifact.relativePath.split('/').pop() ?? artifact.relativePath,
      byteSize: onDisk.size,
    };
  }
}
