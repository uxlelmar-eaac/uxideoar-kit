import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { toNarration, type ScriptBlock } from '../domain/script-blocks';

/** Older versions beyond this are dropped: enough to undo a bad afternoon. */
export const MAX_VERSIONS = 50;

export const VERSION_ORIGINS = [
  'manual',
  'draft',
  'rewrite',
  'chat',
  'restore',
] as const;
export type VersionOrigin = (typeof VERSION_ORIGINS)[number];

/** Keeps `blocks` as a version; empty scripts have nothing worth keeping. */
export async function saveScriptSnapshot(
  prisma: PrismaService,
  scriptId: string,
  blocks: readonly ScriptBlock[],
  meta: { origin: VersionOrigin; label: string },
): Promise<void> {
  if (!toNarration(blocks)) return;
  await prisma.scriptVersion.create({
    data: {
      scriptId,
      origin: meta.origin,
      label: meta.label.trim().slice(0, 120) || 'Versión',
      blocks: blocks as ScriptBlock[],
    },
  });
  const stale = await prisma.scriptVersion.findMany({
    where: { scriptId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_VERSIONS,
    select: { id: true },
  });
  if (stale.length) {
    await prisma.scriptVersion.deleteMany({
      where: { id: { in: stale.map(version => version.id) } },
    });
  }
}
