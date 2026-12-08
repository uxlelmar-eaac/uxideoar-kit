import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  parseProgress,
  type ProgressStep,
} from '../../research/domain/research-progress';
import { parseScriptBlocks, toNarration } from '../domain/script-blocks';

/** Longer than the whole engine chain can take; progress writes keep a live draft fresh. */
export const STALE_WRITING_MS = 5 * 60_000;
export const STALE_MESSAGE =
  'La escritura se interrumpió (el servidor se reinició o tardó demasiado). Vuelve a pulsar «Escribir con IA».';

/** The log of a draft that died: running steps fail and a closing note says why. */
export function closeProgress(value: unknown, now: Date): ProgressStep[] {
  const endedAt = now.toISOString();
  const steps = parseProgress(value);
  return [
    ...steps.map(step =>
      step.state === 'running'
        ? { ...step, state: 'failed' as const, detail: STALE_MESSAGE, endedAt }
        : step,
    ),
    {
      id: (steps.at(-1)?.id ?? 0) + 1,
      label: 'La escritura se detuvo',
      state: 'info',
      detail: STALE_MESSAGE,
      startedAt: endedAt,
      endedAt,
    },
  ];
}

/**
 * A draft lives inside its HTTP request and writes its progress as it goes;
 * one with no progress for `STALE_WRITING_MS` died with the server.
 */
export async function failStaleWriting(
  prisma: PrismaService,
  ownerId: number,
): Promise<void> {
  const now = new Date();
  const stale = await prisma.script.findMany({
    where: {
      ownerId,
      status: 'WRITING',
      updatedAt: { lt: new Date(now.getTime() - STALE_WRITING_MS) },
    },
    select: { id: true, blocks: true, progress: true },
  });
  for (const row of stale) {
    await prisma.script.update({
      where: { id: row.id },
      data: {
        status: toNarration(parseScriptBlocks(row.blocks)) ? 'READY' : 'FAILED',
        lastError: STALE_MESSAGE,
        progress: closeProgress(
          row.progress,
          now,
        ) as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
