import type { Avatar, AvatarShot, AvatarShotStatus } from '../api/avatars.api';

export const SHOT_STATUS_LABEL: Record<AvatarShotStatus, string> = {
  queued: 'En cola',
  generating: 'Generando',
  review: 'Por revisar',
  approved: 'Aprobada',
  failed: 'Falló',
  rejected: 'Descartada',
};

export const SHOT_STATUS_BADGE: Record<AvatarShotStatus, string> = {
  queued: 'queued',
  generating: 'running',
  review: 'waiting',
  approved: 'done',
  failed: 'failed',
  rejected: 'cancelled',
};

export const AVATAR_STATUS_LABEL: Record<Avatar['status'], string> = {
  draft: 'En preparación',
  generating: 'Generando',
  ready: 'Listo',
};

export const ROUTE_LABEL: Record<string, string> = {
  gpu: 'Servidor GPU',
  gemini: 'Gemini',
  grok: 'Grok',
  openai: 'OpenAI',
  upload: 'Tu foto',
};

export const GROUP_LABEL: Record<string, string> = {
  angle: 'Ángulos',
  mouth: 'Bocas (lip-sync)',
  expression: 'Expresiones',
  pose: 'Poses',
  custom: 'Tomas libres',
};

export const GROUP_ORDER = ['angle', 'mouth', 'expression', 'pose', 'custom'];

export const formatUsd = (value: number): string =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(value);

export const isBusy = (shot: Pick<AvatarShot, 'status'>): boolean =>
  shot.status === 'queued' || shot.status === 'generating';

export const candidatesOf = (avatar: Avatar): AvatarShot[] =>
  avatar.shots.filter(shot => shot.group === 'candidate' && shot.status !== 'rejected');

export const setShotsOf = (avatar: Avatar): AvatarShot[] =>
  avatar.shots.filter(shot => shot.group !== 'candidate' && shot.status !== 'rejected');

/** Set shots grouped in display order, each group sorted by slot. */
export const groupShots = (
  shots: readonly AvatarShot[],
): Array<{ group: string; shots: AvatarShot[] }> =>
  GROUP_ORDER.map(group => ({
    group,
    shots: shots.filter(
      shot => (GROUP_ORDER.includes(shot.group) ? shot.group : 'custom') === group,
    ),
  })).filter(entry => entry.shots.length > 0);

/** Where the avatar is in its life: describe, pick the anchor, build the set, or done. */
export type AvatarStep = 'anchor' | 'set' | 'ready';

export const avatarStep = (avatar: Avatar): AvatarStep => {
  if (!avatar.anchorShotId) return 'anchor';
  return avatar.ready ? 'ready' : 'set';
};

export const percent = (value: number | null): string =>
  value === null ? '—' : `${Math.round(value * 100)} %`;

export const AVATAR_STATUS_BADGE: Record<Avatar['status'], string> = {
  draft: 'pending',
  generating: 'running',
  ready: 'done',
};
