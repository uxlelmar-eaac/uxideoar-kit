import type { BadgeEmphasis, BadgeTone } from '@/common/ui';

export function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const ROLE_TONE: Record<string, BadgeTone> = {
  ROOT: 'brand',
  ADMIN: 'brand',
  MODERATOR: 'accent',
  MANAGER: 'info',
  EDITOR: 'info',
  VIEWER: 'neutral',
  AUDITOR: 'warning',
  DEVELOPER: 'success',
  CLIENT: 'neutral',
  GUEST: 'neutral',
};

/** Badge props per role; only ROOT is solid so the most powerful accounts stand out in a list. */
export function roleBadgeProps(role: string): { tone: BadgeTone; emphasis: BadgeEmphasis } {
  const key = role?.toUpperCase() ?? '';
  return { tone: ROLE_TONE[key] ?? 'neutral', emphasis: key === 'ROOT' ? 'solid' : 'outline' };
}

/** @deprecated Use `roleBadgeProps`; only the unused `utils/index.ts` barrel still exports this name (MEJ-20261112-root-utils-barrel). */
export const getRoleBadgeClassName = roleBadgeProps;
