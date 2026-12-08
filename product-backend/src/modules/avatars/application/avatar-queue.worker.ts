import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { removeAvatarFile } from '../infrastructure/avatar-storage';
import { AvatarShotProcessor } from './avatar-shot.processor';

const TICK_MS = 2_000;
const RETENTION_SWEEP_MS = 6 * 60 * 60_000;
/** Candidates and rejected shots are kept 7 days (plan, «Datos», AV-5.4). */
export const DISCARDED_RETENTION_DAYS = 7;

export const queueConcurrency = (
  raw: string | undefined = process.env.AVATAR_QUEUE_CONCURRENCY,
): number => {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 8 ? value : 1;
};

const missingTable = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2021';

/**
 * The generation queue (AV-5.2): shots in `queued` are the queue, so it
 * survives restarts. One shot per user at a time; on boot, shots left in
 * `generating` go back to the queue.
 */
/**
 * Background avatar work is off in unit tests and with
 * `AVATAR_QUEUE_DISABLED=1`; the e2e suite turns it back on with
 * `AVATAR_QUEUE_ENABLED=true`, like `RENDER_WORKER_ENABLED` for renders.
 */
export const avatarWorkersOff = (): boolean =>
  process.env.AVATAR_QUEUE_DISABLED === '1' ||
  (process.env.NODE_ENV === 'test' &&
    process.env.AVATAR_QUEUE_ENABLED !== 'true');

@Injectable()
export class AvatarQueueWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AvatarQueueWorker.name);
  private readonly running = new Map<string, number>();
  private tickTimer: NodeJS.Timeout | null = null;
  private sweepTimer: NodeJS.Timeout | null = null;
  private ticking = false;
  private disabled = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly processor: AvatarShotProcessor,
  ) {}

  async onModuleInit(): Promise<void> {
    if (avatarWorkersOff()) return;
    try {
      const resumed = await this.prisma.avatarShot.updateMany({
        where: { status: 'generating' },
        data: { status: 'queued' },
      });
      if (resumed.count > 0)
        this.logger.log(`Resumed ${resumed.count} avatar shots`);
    } catch (error) {
      if (missingTable(error)) {
        this.logger.warn(
          'Avatar tables are missing; run prisma migrate deploy. Avatar queue is off.',
        );
        return;
      }
      throw error;
    }
    this.tickTimer = setInterval(() => void this.tick(), TICK_MS);
    this.sweepTimer = setInterval(() => void this.sweep(), RETENTION_SWEEP_MS);
    void this.sweep();
  }

  onModuleDestroy(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  /** Claims queued shots, oldest first, one per user, up to the global limit. */
  async tick(): Promise<void> {
    if (this.ticking || this.disabled) return;
    this.ticking = true;
    try {
      const limit = queueConcurrency();
      if (this.running.size >= limit) return;
      const queued = await this.prisma.avatarShot.findMany({
        where: { status: 'queued' },
        orderBy: { createdAt: 'asc' },
        take: 50,
        select: { id: true, avatar: { select: { ownerId: true } } },
      });
      const busyOwners = new Set(this.running.values());
      for (const shot of queued) {
        if (this.running.size >= limit) break;
        const ownerId = shot.avatar.ownerId;
        if (busyOwners.has(ownerId)) continue;
        const claimed = await this.prisma.avatarShot.updateMany({
          where: { id: shot.id, status: 'queued' },
          data: { status: 'generating', attempts: { increment: 1 } },
        });
        if (claimed.count === 0) continue;
        busyOwners.add(ownerId);
        this.running.set(shot.id, ownerId);
        void this.processor
          .process(shot.id)
          .catch((error: unknown) =>
            this.logger.error(`Avatar shot ${shot.id}: ${String(error)}`),
          )
          .finally(() => this.running.delete(shot.id));
      }
    } catch (error) {
      if (missingTable(error)) this.disabled = true;
      else this.logger.warn(`Avatar queue tick failed: ${String(error)}`);
    } finally {
      this.ticking = false;
    }
  }

  /** Deletes candidates and rejected shots older than the retention window, files included. */
  async sweep(now: Date = new Date()): Promise<number> {
    const before = new Date(
      now.getTime() - DISCARDED_RETENTION_DAYS * 24 * 60 * 60_000,
    );
    try {
      const stale = await this.prisma.avatarShot.findMany({
        where: {
          updatedAt: { lt: before },
          OR: [
            { status: 'rejected' },
            { group: 'candidate', status: { in: ['review', 'failed'] } },
          ],
        },
        select: { id: true, avatarId: true, path: true },
      });
      for (const shot of stale) {
        if (shot.path)
          await removeAvatarFile(shot.avatarId, shot.path).catch(
            () => undefined,
          );
      }
      if (stale.length > 0) {
        await this.prisma.avatarShot.deleteMany({
          where: { id: { in: stale.map(shot => shot.id) } },
        });
      }
      return stale.length;
    } catch (error) {
      if (!missingTable(error))
        this.logger.warn(`Avatar retention sweep failed: ${String(error)}`);
      return 0;
    }
  }
}
