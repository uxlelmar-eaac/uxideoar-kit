import type { AvatarOverlay } from '@prisma/client';
import type { OverlaySegment } from '../domain/stop-motion.plan';

export interface OverlayView {
  readonly id: string;
  readonly renderJobId: string;
  readonly avatarId: string | null;
  readonly avatarName: string | null;
  readonly placement: string;
  readonly scale: number;
  readonly jitter: boolean;
  readonly segments: OverlaySegment[];
  /** pending | applying | applied | failed | removed */
  readonly status: string;
  readonly failureReason: string | null;
  /** The video without the layer can be downloaded. */
  readonly hasOriginal: boolean;
  readonly updatedAt: string;
}

export const toOverlayView = (
  row: AvatarOverlay & { avatar?: { name: string } | null },
  hasOriginal: boolean,
): OverlayView => ({
  id: row.id,
  renderJobId: row.renderJobId,
  avatarId: row.avatarId,
  avatarName: row.avatar?.name ?? null,
  placement: row.placement,
  scale: row.scale,
  jitter: row.jitter,
  segments: Array.isArray(row.segments)
    ? (row.segments as unknown as OverlaySegment[])
    : [],
  status: row.status,
  failureReason: row.failureReason,
  hasOriginal,
  updatedAt: row.updatedAt.toISOString(),
});
