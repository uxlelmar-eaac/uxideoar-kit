/**
 * What an avatar is made of (PLAN-AVATARS, ADR-004): a visual-only character
 * with a planned set of transparent shots used as stop motion over a
 * finished video.
 */

export const AVATAR_KINDS = [
  'realistic',
  'illustrated',
  '3d',
  'mascot',
  'object',
] as const;
export type AvatarKind = (typeof AVATAR_KINDS)[number];

export const AVATAR_FRAMINGS = ['bust', 'half', 'full'] as const;
export type AvatarFraming = (typeof AVATAR_FRAMINGS)[number];

export const AVATAR_STATUSES = ['draft', 'generating', 'ready'] as const;
export type AvatarStatus = (typeof AVATAR_STATUSES)[number];

export const SHOT_STATUSES = [
  'queued',
  'generating',
  'review',
  'approved',
  'failed',
  'rejected',
] as const;
export type ShotStatus = (typeof SHOT_STATUSES)[number];

export const SHOT_GROUPS = [
  'candidate',
  'angle',
  'mouth',
  'expression',
  'pose',
  'sheet',
  'custom',
] as const;
export type ShotGroup = (typeof SHOT_GROUPS)[number];

export const AVATAR_STYLE_PRESETS = [
  'photo',
  'flat-illustration',
  'anime',
  'cartoon-3d',
  'clay',
  'watercolor',
  'comic',
  'pixel-art',
] as const;
export type AvatarStylePreset = (typeof AVATAR_STYLE_PRESETS)[number];

export const AVATAR_NAME_MAX = 80;
export const AVATAR_DESCRIPTION_MIN = 3;
export const AVATAR_DESCRIPTION_MAX = 2000;
export const SHOT_NOTE_MAX = 300;
export const CUSTOM_SHOT_PROMPT_MAX = 400;
/** Anchor candidates generated per round (plan, decision 14 to 18). */
export const ANCHOR_CANDIDATE_COUNT = 4;

export class AvatarRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AvatarRuleViolationError';
  }
}

const isOneOf = <T extends string>(
  values: readonly T[],
  raw: unknown,
): raw is T =>
  typeof raw === 'string' && (values as readonly string[]).includes(raw);

export const parseAvatarKind = (raw: unknown): AvatarKind => {
  if (!isOneOf(AVATAR_KINDS, raw))
    throw new AvatarRuleViolationError(
      'AVATAR_KIND',
      'Tipo de avatar desconocido.',
    );
  return raw;
};

export const parseAvatarFraming = (raw: unknown): AvatarFraming => {
  if (!isOneOf(AVATAR_FRAMINGS, raw))
    throw new AvatarRuleViolationError(
      'AVATAR_FRAMING',
      'Encuadre desconocido.',
    );
  return raw;
};

export const parseStylePreset = (raw: unknown): AvatarStylePreset | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  if (!isOneOf(AVATAR_STYLE_PRESETS, raw))
    throw new AvatarRuleViolationError('AVATAR_STYLE', 'Estilo desconocido.');
  return raw;
};

export const normalizeAvatarName = (raw: unknown): string => {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!name)
    throw new AvatarRuleViolationError(
      'AVATAR_NAME',
      'Ponle nombre al avatar.',
    );
  return name.slice(0, AVATAR_NAME_MAX);
};

export const normalizeAvatarDescription = (raw: unknown): string => {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (
    text.length < AVATAR_DESCRIPTION_MIN ||
    text.length > AVATAR_DESCRIPTION_MAX
  ) {
    throw new AvatarRuleViolationError(
      'AVATAR_DESCRIPTION',
      `Describe el avatar con ${AVATAR_DESCRIPTION_MIN} a ${AVATAR_DESCRIPTION_MAX} caracteres.`,
    );
  }
  return text;
};

export const normalizeShotNote = (raw: unknown): string | null => {
  const note = typeof raw === 'string' ? raw.trim() : '';
  return note ? note.slice(0, SHOT_NOTE_MAX) : null;
};

/** Name of the copy made by «Duplicar». */
export const duplicateAvatarName = (name: string): string =>
  `${name} (copia)`.slice(0, AVATAR_NAME_MAX);
