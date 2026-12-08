import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  RENDER_ARTIFACT_KIND,
  RENDER_JOB_STATUS,
  type RenderArtifact,
  type RenderJob,
  type RenderJobStatus,
} from '../domain/render-job.type';
import type { RenderSubtitles } from '../domain/render-subtitles';
import { storableArtifacts } from './artifact-kind.probe';
import { audioColumnsOf } from './render-job-audio.columns';
import { finishColumnsOf } from './render-job-finish.columns';
import { toArtifactRow, toDomain } from './render-job.mapper';
import { promoteThumbnailToStudioCover } from './studio-cover.promote';
import { linkStudioDelivery } from './studio-delivery.link';

/** Remote databases and long renders on the same process need more than Prisma's 5 s. */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * Translates the render domain contract to the `render_jobs` and
 * `render_artifacts` tables. No Prisma type ever leaves this class.
 */
@Injectable()
export class RenderJobRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(job: RenderJob, ownerId: number | null): Promise<RenderJob> {
    const row = await this.prisma.renderJob.create({
      data: {
        id: job.id,
        organizationId: job.organizationId,
        ownerId,
        status: job.status,
        templateId: job.source.templateId,
        styleId: job.styleId,
        studioProjectId: job.studioProjectId,
        scriptText: job.source.scriptText,
        scenes: job.scenes ? (job.scenes as unknown as Prisma.InputJsonValue) : undefined,
        voiceEnabled: job.source.voiceEnabled,
        voiceId: job.source.voiceId ?? null,
        musicAssetId: job.source.musicAssetId,
        narrationAssetId: job.source.narrationAssetId ?? null,
        lookId: job.source.lookId ?? null,
        visualStyleId: job.source.visualStyleId ?? null,
        ...audioColumnsOf(job.source),
        ...finishColumnsOf(job.source),
        videoId: job.videoId ?? null,
        cutId: job.cutId ?? null,
        failureReason: job.failureReason,
        createdAt: new Date(job.createdAt),
        updatedAt: new Date(job.updatedAt),
        artifacts: { create: job.artifacts.map(toArtifactRow) },
      },
      include: { artifacts: true },
    });
    await linkStudioDelivery(this.prisma, job, ownerId);
    return toDomain(row);
  }

  /**
   * `ownerScope` narrows the lookup to one owner: a job from someone else then
   * reads as "not found", so nobody can confirm what exists outside their scope.
   */
  async findById(id: string, ownerScope?: number): Promise<RenderJob | null> {
    const row = await this.prisma.renderJob.findFirst({
      where: { id, ...(ownerScope === undefined ? {} : { ownerId: ownerScope }) },
      include: { artifacts: true },
    });
    return row ? toDomain(row) : null;
  }

  /** Jobs still waiting or rendering for one owner (the per-user queue cap). */
  async countOpen(ownerId: number): Promise<number> {
    return this.prisma.renderJob.count({
      where: { ownerId, status: { in: [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.RUNNING] } },
    });
  }

  /**
   * Newest first, one page at a time. The cursor is the `createdAt` of the last
   * row already seen, so a job created between pages never shifts the window.
   */
  async listRecent(options: {
    limit: number;
    cursor?: string;
    ownerScope?: number;
    /** A video's renders; `null` keeps the renders no workshop video owns. */
    videoScope?: string | null;
  }): Promise<{ jobs: RenderJob[]; nextCursor: string | null }> {
    const rows = await this.prisma.renderJob.findMany({
      where: {
        ...(options.ownerScope === undefined ? {} : { ownerId: options.ownerScope }),
        ...(options.videoScope === undefined ? {} : { videoId: options.videoScope }),
        ...(options.cursor ? { createdAt: { lt: new Date(options.cursor) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit + 1,
      include: { artifacts: true },
    });

    const hasMore = rows.length > options.limit;
    const page = hasMore ? rows.slice(0, options.limit) : rows;
    const last = page[page.length - 1];

    return {
      jobs: page.map(toDomain),
      nextCursor: hasMore && last ? last.createdAt.toISOString() : null,
    };
  }

  /**
   * Takes the oldest queued job and moves it to `RUNNING` in one statement.
   * `SKIP LOCKED` keeps two workers from claiming the same row when both poll.
   * A single UPDATE needs no interactive transaction, so a slow database or a
   * busy event loop can no longer expire it halfway (Prisma's 5 s limit).
   */
  async claimNextQueued(): Promise<RenderJob | null> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`UPDATE render_jobs
                 SET status = 'RUNNING', "updatedAt" = NOW()
                 WHERE id = (
                   SELECT id FROM render_jobs
                   WHERE status::text = 'QUEUED'
                   ORDER BY "createdAt" ASC
                   LIMIT 1
                   FOR UPDATE SKIP LOCKED
                 )
                 RETURNING id`,
    );
    const claimedId = rows[0]?.id;
    if (!claimedId) {
      return null;
    }
    const row = await this.prisma.renderJob.findUnique({
      where: { id: claimedId },
      include: { artifacts: true },
    });
    return row ? toDomain(row) : null;
  }

  /**
   * Moves the job only when it is still in one of the expected statuses.
   * Returns `false` when another process got there first, so the caller decides
   * what to do instead of overwriting a status it does not own.
   */
  private async compareAndSetStatus(params: {
    id: string;
    from: readonly RenderJobStatus[];
    to: RenderJobStatus;
    failureReason?: string | null;
  }): Promise<boolean> {
    const { count } = await this.prisma.renderJob.updateMany({
      where: { id: params.id, status: { in: [...params.from] } },
      data: {
        status: params.to,
        failureReason: params.failureReason ?? null,
        updatedAt: new Date(),
      },
    });
    return count === 1;
  }

  /** Deja constancia del avance sin tocar el estado; lo lee el canal en vivo. */
  async reportProgress(id: string, stage: string, progress: number): Promise<void> {
    await this.prisma.renderJob.updateMany({
      where: { id },
      data: { stage, progress: Math.min(100, Math.max(0, progress)) },
    });
  }

  markRunning(id: string): Promise<boolean> {
    return this.compareAndSetStatus({
      id,
      from: [RENDER_JOB_STATUS.QUEUED],
      to: RENDER_JOB_STATUS.RUNNING,
    });
  }

  markFailed(id: string, failureReason: string): Promise<boolean> {
    return this.compareAndSetStatus({
      id,
      from: [RENDER_JOB_STATUS.RUNNING],
      to: RENDER_JOB_STATUS.FAILED,
      failureReason,
    });
  }

  markCancelled(id: string): Promise<boolean> {
    return this.compareAndSetStatus({
      id,
      from: [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.RUNNING],
      to: RENDER_JOB_STATUS.CANCELLED,
    });
  }

  /** Success and artifacts in the same transaction: a success without video must not exist. */
  async markSucceeded(
    id: string,
    produced: readonly RenderArtifact[],
  ): Promise<boolean> {
    const artifacts = await storableArtifacts(this.prisma, produced);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.renderJob.updateMany({
        where: { id, status: RENDER_JOB_STATUS.RUNNING },
        data: { status: RENDER_JOB_STATUS.SUCCEEDED, failureReason: null, updatedAt: new Date() },
      });
      if (count !== 1) {
        return false;
      }
      await tx.renderArtifact.createMany({
        data: artifacts.map((artifact) => ({ renderJobId: id, ...toArtifactRow(artifact) })),
      });
      return true;
    }, TRANSACTION_OPTIONS);
  }

  /**
   * A project's Video stage showing `fromJobId` follows its replacement (a
   * re-render with edited subtitles), even when both belong to a workshop video.
   */
  async moveStudioDelivery(fromJobId: string, toJobId: string): Promise<void> {
    await this.prisma.projectArtifact.updateMany({
      where: { readyKey: 'out/final.mp4', renderJobId: fromJobId },
      data: { kind: 'render_job', renderJobId: toJobId, textContent: toJobId },
    });
  }

  /**
   * When a studio-linked job succeeds, promote placeholder project artifacts so
   * Video/Entrega stages become honestly done.
   */
  async promoteStudioArtifacts(
    job: RenderJob,
    artifacts: readonly RenderArtifact[],
  ): Promise<void> {
    const projectId = job.studioProjectId;
    if (!projectId) return;

    const video = await this.prisma.projectArtifact.findFirst({
      where: {
        projectId,
        readyKey: 'out/final.mp4',
        renderJobId: job.id,
      },
    });
    if (video) {
      await this.prisma.projectArtifact.update({
        where: { id: video.id },
        data: { kind: 'video' },
      });
    }

    const cover = await this.prisma.projectArtifact.findFirst({
      where: { projectId, readyKey: 'cover.png' },
    });
    if (cover && (cover.kind === 'cover_pending' || cover.renderJobId === job.id)) {
      const thumb = artifacts.find(
        (row) => row.kind === RENDER_ARTIFACT_KIND.THUMBNAIL,
      );
      const promoted = thumb
        ? await promoteThumbnailToStudioCover({
            projectId,
            jobId: job.id,
            thumbnailRelativePath: thumb.relativePath,
          })
        : null;
      await this.prisma.projectArtifact.update({
        where: { id: cover.id },
        data: {
          kind: 'image',
          renderJobId: job.id,
          textContent: `thumbnail:${job.id}`,
          storedPath: promoted?.storedPath ?? null,
          byteSize: promoted?.byteSize ?? 0,
        },
      });
    }

    const narration = await this.prisma.projectArtifact.findFirst({
      where: {
        projectId,
        readyKey: 'narration.wav',
        kind: 'voice_pending',
      },
    });
    if (narration) {
      await this.prisma.projectArtifact.update({
        where: { id: narration.id },
        data: { kind: 'voice' },
      });
    }

    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { updatedAt: new Date(), status: 'COMPLETED' },
    });
  }

  /** Updates VIDEO artifact metadata after a subtitle re-burn. */
  async updateVideoArtifactMeta(
    jobId: string,
    meta: { byteSize: number; checksumSha256: string },
  ): Promise<void> {
    await this.prisma.renderArtifact.updateMany({
      where: { renderJobId: jobId, kind: RENDER_ARTIFACT_KIND.VIDEO },
      data: {
        byteSize: meta.byteSize,
        checksumSha256: meta.checksumSha256,
      },
    });
    await this.prisma.renderJob.update({
      where: { id: jobId },
      data: { updatedAt: new Date() },
    });
  }

  /** Stores the subtitles a job burns (a reapplied style or new ranges). */
  async updateSubtitles(
    jobId: string,
    subtitles: RenderSubtitles,
  ): Promise<void> {
    await this.prisma.renderJob.update({
      where: { id: jobId },
      data: {
        captionStyle: subtitles as unknown as Prisma.InputJsonValue,
        updatedAt: new Date(),
      },
    });
  }
}
