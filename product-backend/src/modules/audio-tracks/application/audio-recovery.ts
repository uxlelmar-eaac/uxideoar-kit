import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseProgress, type ProgressStep } from '../../research/domain/research-progress';

/** Every take and the mix write progress as they go; this long without a write means the server died. */
export const STALE_GENERATING_MS = 10 * 60_000;
export const STALE_GENERATING_MESSAGE =
  'La generación se interrumpió (el servidor se reinició o tardó demasiado). Vuelve a pulsar «Generar todo».';

/** The log of a run that died: running steps fail and a closing note says why. */
export function closeProgress(value: unknown, now: Date): ProgressStep[] {
  const endedAt = now.toISOString();
  const steps = parseProgress(value);
  return [
    ...steps.map((step) =>
      step.state === 'running' ? { ...step, state: 'failed' as const, detail: STALE_GENERATING_MESSAGE, endedAt } : step,
    ),
    {
      id: (steps.at(-1)?.id ?? 0) + 1,
      label: 'La generación se detuvo',
      state: 'info',
      detail: STALE_GENERATING_MESSAGE,
      startedAt: endedAt,
      endedAt,
    },
  ];
}

/** Tracks left in GENERATING by a dead request go back to DRAFT with a closing note. */
export async function failStaleGenerating(prisma: PrismaService, ownerId: number): Promise<void> {
  const now = new Date();
  const stale = await prisma.audioTrack.findMany({
    where: { ownerId, status: 'GENERATING', updatedAt: { lt: new Date(now.getTime() - STALE_GENERATING_MS) } },
    select: { id: true, progress: true },
  });
  for (const row of stale) {
    await prisma.audioTrack.update({
      where: { id: row.id },
      data: {
        status: 'DRAFT',
        lastError: STALE_GENERATING_MESSAGE,
        progress: closeProgress(row.progress, now) as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
