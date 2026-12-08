import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma, type AvatarOverlay } from '@prisma/client';
import { access, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  RenderVideoLayers,
  type VideoLayer,
} from '../../render/application/render-video-layers';
import {
  RenderJobService,
  type RenderActor,
} from '../../render/application/render-job.service';
import { RENDER_JOB_STATUS } from '../../render/domain/render-job.type';
import { READY_SLOTS } from '../domain/avatar-shot-catalog';
import {
  parseSegments,
  slotsUsedBy,
  StopMotionPlanError,
  TALK_ANGLES,
} from '../domain/stop-motion.plan';
import {
  clampScale,
  parsePlacement,
} from '../infrastructure/avatar-overlay.ffmpeg';
import {
  probeVideo,
  type MouthTrack,
} from '../infrastructure/stop-motion.audio';
import {
  AvatarOverlayComposer,
  OVERLAY_VIDEO_FILE,
} from './avatar-overlay.composer';
import { toOverlayView, type OverlayView } from './avatar-overlay.view';
import { avatarWorkersOff } from './avatar-queue.worker';

export interface OverlayRequest {
  readonly avatarId: string;
  readonly placement?: unknown;
  readonly scale?: unknown;
  readonly jitter?: boolean;
  readonly segments?: unknown;
}

const SWEEP_MS = 15_000;

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * The avatar layer of one finished video (PLAN-AVATARS phase 4): apply,
 * change, remove and keep it above re-burned subtitles. Composition runs in
 * the background; the client polls the overlay status.
 */
@Injectable()
export class AvatarOverlayService
  implements VideoLayer, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(AvatarOverlayService.name);
  private readonly running = new Map<string, Promise<boolean>>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly renderJobs: RenderJobService,
    private readonly layers: RenderVideoLayers,
    private readonly composer: AvatarOverlayComposer,
  ) {}

  onModuleInit(): void {
    this.layers.register(this);
    if (avatarWorkersOff()) return;
    // After a restart, half-done layers start again (AV-5.2).
    void this.prisma.avatarOverlay
      .updateMany({
        where: { status: 'applying' },
        data: { status: 'pending' },
      })
      .catch(() => undefined);
    this.timer = setInterval(() => void this.sweep(), SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async get(jobId: string, actor: RenderActor): Promise<OverlayView | null> {
    await this.renderJobs.findById(jobId, actor);
    const row = await this.prisma.avatarOverlay.findUnique({
      where: { renderJobId: jobId },
      include: { avatar: { select: { name: true } } },
    });
    if (!row) return null;
    const files = await this.composer
      .filesOf(jobId, row.ownerId)
      .catch(() => null);
    return toOverlayView(row, files ? await exists(files.original) : false);
  }

  /** Mouth track and waveform of the narration, for the preview and timeline. */
  async track(jobId: string, actor: RenderActor): Promise<MouthTrack> {
    const job = await this.renderJobs.findById(jobId, actor);
    this.assertSucceeded(job.status);
    return this.composer.trackOf(await this.composer.filesOf(jobId, actor.id));
  }

  async apply(
    jobId: string,
    actor: RenderActor,
    request: OverlayRequest,
  ): Promise<OverlayView> {
    const job = await this.renderJobs.findById(jobId, actor);
    this.assertSucceeded(job.status);
    const avatar = await this.prisma.avatar.findFirst({
      where: { id: request.avatarId, ownerId: actor.id },
    });
    if (!avatar) throw new NotFoundException('Avatar no encontrado.');
    const approved = await this.composer.approvedShots(avatar.id);
    const missing = READY_SLOTS.filter(slot => !approved.has(slot));
    if (missing.length > 0)
      throw new ConflictException({
        code: 'AVATAR_NOT_READY',
        message: `Al avatar le faltan tomas aprobadas: ${missing.join(', ')}.`,
      });
    const files = await this.composer.filesOf(jobId, actor.id);
    const { duration } = await probeVideo(await this.composer.basePath(files));
    const segments = this.validSegments(request.segments, duration, approved);
    const data = {
      avatarId: avatar.id,
      placement: parsePlacement(request.placement),
      scale: clampScale(request.scale),
      jitter: request.jitter !== false,
      segments: segments as unknown as Prisma.InputJsonValue,
      status: 'applying',
      failureReason: null,
    };
    await this.prisma.avatarOverlay.upsert({
      where: { renderJobId: jobId },
      create: { ...data, renderJobId: jobId, ownerId: actor.id },
      update: data,
    });
    void this.run(jobId);
    return (await this.get(jobId, actor))!;
  }

  /** Puts the original back as the main video; the settings stay for later. */
  async remove(jobId: string, actor: RenderActor): Promise<OverlayView | null> {
    await this.renderJobs.findById(jobId, actor);
    await this.running.get(jobId);
    const row = await this.prisma.avatarOverlay.findUnique({
      where: { renderJobId: jobId },
    });
    if (!row) return null;
    const files = await this.composer.filesOf(jobId, row.ownerId);
    if (await exists(files.original)) {
      await copyFile(files.original, files.video);
      await this.layers.refreshMeta(jobId, files.video);
      await rm(files.original, { force: true });
    }
    await rm(join(files.dir, OVERLAY_VIDEO_FILE), { force: true });
    await this.prisma.avatarOverlay.update({
      where: { renderJobId: jobId },
      data: { status: 'removed', outputPath: null, failureReason: null },
    });
    return this.get(jobId, actor);
  }

  /** The video without the layer, for download (AV-4.6). */
  async originalPath(jobId: string, actor: RenderActor): Promise<string> {
    await this.renderJobs.findById(jobId, actor);
    const files = await this.composer.filesOf(jobId, actor.id);
    if (!(await exists(files.original)))
      throw new NotFoundException('Este video no tiene capa de avatar.');
    return files.original;
  }

  /** `VideoLayer`: compose again over a new base (subtitle re-burn). */
  async reapply(jobId: string): Promise<boolean> {
    const row = await this.prisma.avatarOverlay.findUnique({
      where: { renderJobId: jobId },
    });
    if (!row || row.status === 'removed') return false;
    return this.run(jobId);
  }

  /** `VideoLayer`: a burned-captions re-render gets the same layer, pending. */
  async carryOver(fromJobId: string, toJobId: string): Promise<void> {
    const row = await this.prisma.avatarOverlay.findUnique({
      where: { renderJobId: fromJobId },
    });
    // Without its avatar the copy would have no shots to start from.
    if (!row?.avatarId || row.status === 'removed') return;
    await this.prisma.avatarOverlay.create({
      data: {
        renderJobId: toJobId,
        ownerId: row.ownerId,
        avatarId: row.avatarId,
        placement: row.placement,
        scale: row.scale,
        jitter: row.jitter,
        segments: row.segments as Prisma.InputJsonValue,
        status: 'pending',
      },
    });
  }

  /** Pending layers whose video finished (re-burn copies, restarts). */
  async sweep(): Promise<void> {
    const pending = await this.prisma.avatarOverlay
      .findMany({
        where: {
          status: 'pending',
          renderJob: { status: RENDER_JOB_STATUS.SUCCEEDED },
        },
        take: 5,
      })
      .catch(() => [] as AvatarOverlay[]);
    for (const row of pending) {
      await this.prisma.avatarOverlay.update({
        where: { id: row.id },
        data: { status: 'applying' },
      });
      await this.run(row.renderJobId);
    }
  }

  private run(jobId: string): Promise<boolean> {
    const previous = this.running.get(jobId) ?? Promise.resolve(true);
    const next = previous.then(() => this.composeNow(jobId));
    this.running.set(jobId, next);
    void next.finally(() => {
      if (this.running.get(jobId) === next) this.running.delete(jobId);
    });
    return next;
  }

  private async composeNow(jobId: string): Promise<boolean> {
    const row = await this.prisma.avatarOverlay.findUnique({
      where: { renderJobId: jobId },
    });
    if (!row || row.status === 'removed') return false;
    try {
      await this.composer.compose(row);
      await this.prisma.avatarOverlay.update({
        where: { id: row.id },
        data: {
          status: 'applied',
          outputPath: OVERLAY_VIDEO_FILE,
          failureReason: null,
        },
      });
      return true;
    } catch (error) {
      this.logger.warn(`Avatar overlay ${jobId} failed: ${String(error)}`);
      await this.prisma.avatarOverlay.update({
        where: { id: row.id },
        data: {
          status: 'failed',
          failureReason: String(
            error instanceof Error ? error.message : error,
          ).slice(0, 500),
        },
      });
      return false;
    }
  }

  private validSegments(
    raw: unknown,
    duration: number,
    approved: ReadonlyMap<string, string>,
  ) {
    try {
      const segments = parseSegments(raw, duration);
      const unknown = slotsUsedBy(segments).filter(
        slot => !approved.has(slot) && !TALK_ANGLES.includes(slot),
      );
      if (unknown.length > 0)
        throw new StopMotionPlanError(
          'SHOT_NOT_APPROVED',
          `Tomas sin aprobar en los tramos: ${unknown.join(', ')}.`,
        );
      return segments;
    } catch (error) {
      if (error instanceof StopMotionPlanError)
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      throw error;
    }
  }

  private assertSucceeded(status: string): void {
    if (status !== RENDER_JOB_STATUS.SUCCEEDED)
      throw new ConflictException({
        code: 'RENDER_JOB_NOT_READY',
        message: 'La capa de avatar solo va sobre un video terminado.',
      });
  }
}
