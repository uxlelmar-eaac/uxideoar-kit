import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { renderWorkspaceRoot } from '../infrastructure/render-workspace';

export const DEFAULT_RENDER_RETENTION_DAYS = 30;
const SWEEP_INTERVAL_MS = 6 * 60 * 60_000;
const FIRST_SWEEP_DELAY_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** Job folders are named after the job UUID; nothing else in the root is touched. */
const JOB_DIRECTORY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `0` keeps renders forever. */
export const retentionDays = (): number => {
  const raw = process.env.RENDER_RETENTION_DAYS;
  if (raw === undefined || raw.trim() === '')
    return DEFAULT_RENDER_RETENTION_DAYS;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0
    ? value
    : DEFAULT_RENDER_RETENTION_DAYS;
};

/**
 * Deletes the folders of renders last touched more than `days` ago and returns
 * the job ids it removed. Downloads of those jobs then answer 404.
 */
export const sweepExpiredRenders = async (
  root: string,
  days: number,
  now: number = Date.now(),
): Promise<string[]> => {
  if (days <= 0) return [];
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const removed: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !JOB_DIRECTORY.test(entry.name)) continue;
    const folder = join(root, entry.name);
    const info = await stat(folder).catch(() => null);
    if (!info || now - info.mtimeMs < days * DAY_MS) continue;
    await rm(folder, { recursive: true, force: true });
    const { getObjectStorage } = await import(
      '../../../common/infrastructure/object-storage/object-storage.accessor'
    );
    const storage = getObjectStorage();
    if (storage?.driver() === 'r2' && storage.removePrefix) {
      await storage.removePrefix(`renders/${entry.name}`);
    }
    removed.push(entry.name);
  }
  return removed;
};

/** Runs the sweep where the worker runs, so one process owns the disk. */
@Injectable()
export class RenderRetention implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RenderRetention.name);
  private timers: NodeJS.Timeout[] = [];

  onModuleInit(): void {
    if (process.env.RENDER_WORKER_ENABLED === 'false' || retentionDays() === 0)
      return;
    const first = setTimeout(() => void this.sweep(), FIRST_SWEEP_DELAY_MS);
    const every = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  async sweep(): Promise<void> {
    try {
      const removed = await sweepExpiredRenders(
        renderWorkspaceRoot(),
        retentionDays(),
      );
      if (removed.length > 0) {
        this.logger.log(
          `Removed ${removed.length} renders older than ${retentionDays()} days`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Render retention sweep failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
