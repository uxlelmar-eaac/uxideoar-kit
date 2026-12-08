import type { Avatar, AvatarShot } from '@prisma/client';
import {
  READY_SLOTS,
  isCandidateSlot,
  slotLabel,
} from '../domain/avatar-shot-catalog';

export interface AvatarShotView {
  readonly id: string;
  readonly group: string;
  readonly slot: string;
  readonly label: string;
  readonly prompt: string;
  readonly note: string | null;
  readonly provider: string | null;
  readonly costUsd: number | null;
  readonly similarity: number | null;
  readonly status: string;
  readonly attempts: number;
  readonly failureReason: string | null;
  readonly validation: unknown;
  readonly approvedAt: string | null;
  readonly updatedAt: string;
  readonly hasImage: boolean;
}

export interface AvatarView {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly framing: string;
  readonly description: string;
  readonly stylePreset: string | null;
  readonly stylePrompt: string | null;
  readonly hasStyleRef: boolean;
  readonly styleFromBrand: boolean;
  readonly anchorSlot: string;
  readonly anchorShotId: string | null;
  readonly templateId: string;
  readonly sourceCount: number;
  readonly projectId: string | null;
  readonly consentAt: string | null;
  readonly status: string;
  readonly ready: boolean;
  readonly archivedAt: string | null;
  readonly folderId: string | null;
  /** Shot shown on the gallery card: the anchor, else the first approved one. */
  readonly coverShotId: string | null;
  readonly coverVersion: string | null;
  readonly counts: Readonly<
    Record<'total' | 'approved' | 'review' | 'generating' | 'failed', number>
  >;
  readonly costUsd: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly shots: readonly AvatarShotView[];
}

const money = (value: AvatarShot['costUsd']): number | null =>
  value === null ? null : Number(value);

export const shotView = (shot: AvatarShot): AvatarShotView => ({
  id: shot.id,
  group: shot.group,
  slot: shot.slot,
  label: slotLabel(shot.slot),
  prompt: shot.prompt,
  note: shot.note,
  provider: shot.provider,
  costUsd: money(shot.costUsd),
  similarity: shot.similarity,
  status: shot.status,
  attempts: shot.attempts,
  failureReason: shot.failureReason,
  validation: shot.validation ?? null,
  approvedAt: shot.approvedAt?.toISOString() ?? null,
  updatedAt: shot.updatedAt.toISOString(),
  hasImage: shot.path !== null,
});

/** Ready when the minimum stop motion set (front + 6 mouths) is approved. */
export const isAvatarReady = (
  shots: readonly Pick<AvatarShot, 'slot' | 'status'>[],
): boolean =>
  READY_SLOTS.every(slot =>
    shots.some(shot => shot.slot === slot && shot.status === 'approved'),
  );

const sourceCount = (raw: unknown): number =>
  Array.isArray(raw) ? raw.length : 0;

export const avatarView = (
  avatar: Avatar,
  shots: readonly AvatarShot[],
  withShots: boolean,
): AvatarView => {
  const setShots = shots.filter(shot => !isCandidateSlot(shot.slot));
  const anchor = shots.find(
    shot => shot.id === avatar.anchorShotId && shot.path !== null,
  );
  const cover =
    anchor ??
    setShots.find(shot => shot.status === 'approved' && shot.path !== null) ??
    null;
  const count = (status: string) =>
    setShots.filter(shot => shot.status === status).length;
  return {
    id: avatar.id,
    name: avatar.name,
    kind: avatar.kind,
    framing: avatar.framing,
    description: avatar.description,
    stylePreset: avatar.stylePreset,
    stylePrompt: avatar.stylePrompt,
    hasStyleRef: avatar.styleRefPath !== null,
    styleFromBrand: avatar.styleFromBrand,
    anchorSlot: avatar.anchorSlot,
    anchorShotId: avatar.anchorShotId,
    templateId: avatar.templateId,
    sourceCount: sourceCount(avatar.sourcePaths),
    projectId: avatar.projectId,
    consentAt: avatar.consentAt?.toISOString() ?? null,
    status: avatar.status,
    ready: isAvatarReady(setShots),
    archivedAt: avatar.archivedAt?.toISOString() ?? null,
    folderId: avatar.folderId,
    coverShotId: cover?.id ?? null,
    coverVersion: cover?.updatedAt.toISOString() ?? null,
    counts: {
      total: setShots.length,
      approved: count('approved'),
      review: count('review'),
      generating: count('generating') + count('queued'),
      failed: count('failed'),
    },
    costUsd:
      Math.round(
        shots.reduce((sum, shot) => sum + (money(shot.costUsd) ?? 0), 0) *
          10_000,
      ) / 10_000,
    createdAt: avatar.createdAt.toISOString(),
    updatedAt: avatar.updatedAt.toISOString(),
    shots: withShots ? shots.map(shotView) : [],
  };
};
