import { createHash } from 'node:crypto';
import type { PrismaService } from '../../../../common/infrastructure/database/prisma.service';
import { getObjectStorage } from '../../../../common/infrastructure/object-storage/object-storage.accessor';
import { assetObjectKey } from '../../../../common/infrastructure/object-storage/storage-keys';
import type { AssetService } from '../../../assets/application/asset.service';
import type { SceneClip } from '../../domain/scene-clip-engine';

const MAX_ERROR_CHARS = 300;

/**
 * A deterministic clip a little off the scene length still fits: the render
 * trims it, or stretches it up to 1.5×. Past this share it is drawn again.
 */
export const CACHED_SECONDS_TOLERANCE = 0.12;

/** Scenes without a still key their cache on this id; `scene_clips` has no foreign key on it. */
export const NO_SOURCE_ASSET_ID = 0;

export interface SidecarClipKey {
  readonly sourceAssetId: number;
  readonly providerId: string;
  readonly promptHash: string;
  readonly aspect: string;
}

export interface SidecarClipStart {
  readonly rowId: string;
  /** Job already running on the sidecar for this clip, to poll instead of submitting again. */
  readonly resumeJobId: string | null;
}

export const hashOf = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export const fitsCachedSeconds = (cachedSeconds: number | null, wantedSeconds: number, exact: boolean): boolean => {
  if (cachedSeconds === null || wantedSeconds <= 0) return false;
  const drift = Math.abs(cachedSeconds - wantedSeconds) / wantedSeconds;
  return exact ? drift < 0.02 : drift <= CACHED_SECONDS_TOLERANCE;
};

/**
 * Caches sidecar clips in `scene_clips` and keeps them in the owner's
 * library (`origin: anim_clip`), so another format, a re-render or a
 * prefetch does not draw the same scene twice.
 */
export class SidecarClipStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetService | null,
  ) {}

  /** A ready clip of the owner close enough to `wantedSeconds`, or null. */
  async cached(ownerId: number, key: SidecarClipKey, wantedSeconds: number, exact: boolean): Promise<SceneClip | null> {
    const row = await this.prisma.sceneClip.findUnique({ where: { sourceAssetId_providerId_promptHash_aspect: key } });
    if (row?.status !== 'ready' || row.clipAssetId === null || row.ownerId !== ownerId) return null;
    if (!fitsCachedSeconds(row.seconds, wantedSeconds, exact)) return null;
    const stillThere = await this.prisma.userAsset.findFirst({
      where: { id: row.clipAssetId, userId: ownerId },
      select: { id: true },
    });
    return stillThere ? { assetId: row.clipAssetId, seconds: row.seconds ?? wantedSeconds } : null;
  }

  /**
   * Marks the clip as being drawn; null when another owner holds the same key.
   * A pending row whose sidecar job started less than `resumeWithinMs` ago
   * hands back that job id, so the caller polls it instead of drawing again.
   */
  async begin(ownerId: number, key: SidecarClipKey, model: string, resumeWithinMs = 0): Promise<SidecarClipStart | null> {
    const existing = await this.prisma.sceneClip.findUnique({ where: { sourceAssetId_providerId_promptHash_aspect: key } });
    if (existing && existing.ownerId !== ownerId) return null;
    if (
      existing?.status === 'pending' &&
      existing.externalId &&
      resumeWithinMs > 0 &&
      Date.now() - existing.updatedAt.getTime() < resumeWithinMs
    ) {
      return { rowId: existing.id, resumeJobId: existing.externalId };
    }
    const row = await this.prisma.sceneClip.upsert({
      where: { sourceAssetId_providerId_promptHash_aspect: key },
      create: { ...key, ownerId, model, status: 'pending' },
      update: { status: 'pending', error: null, clipAssetId: null, externalId: null, model },
    });
    return { rowId: row.id, resumeJobId: null };
  }

  /** The sidecar job id, so an interrupted prefetch can pick the poll up again. */
  async remember(rowId: string, externalId: string): Promise<void> {
    await this.prisma.sceneClip.update({ where: { id: rowId }, data: { externalId } }).catch(() => undefined);
  }

  async save(rowId: string, ownerId: number, bytes: Buffer, name: string, prompt: string, seconds: number): Promise<SceneClip> {
    if (!this.assets) throw new Error('The asset library is not available to store the clip.');
    const asset = await this.assets.store(ownerId, bytes, name, { origin: 'anim_clip', prompt });
    await this.prisma.sceneClip.update({
      where: { id: rowId },
      data: { status: 'ready', clipAssetId: asset.id, seconds, error: null },
    });
    return { assetId: asset.id, seconds };
  }

  async fail(rowId: string, message: string): Promise<void> {
    await this.prisma.sceneClip
      .update({ where: { id: rowId }, data: { status: 'failed', error: message.slice(0, MAX_ERROR_CHARS) } })
      .catch(() => undefined);
  }

  /** Bytes of an image of the owner's library, for engines that start from the still. */
  async stillOf(ownerId: number, assetId: number): Promise<{ data: string; mimeType: string } | null> {
    const row = await this.prisma.userAsset.findFirst({
      where: { id: assetId, userId: ownerId, kind: 'IMAGE' },
      select: { storedPath: true, mimeType: true },
    });
    if (!row) return null;
    const storage = getObjectStorage();
    if (!storage) return null;
    const bytes = await storage.get(assetObjectKey(row.storedPath));
    return { data: bytes.toString('base64'), mimeType: row.mimeType };
  }
}
