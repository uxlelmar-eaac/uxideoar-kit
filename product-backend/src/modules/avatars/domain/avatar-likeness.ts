/**
 * Likeness gate (AV-1.9): a shot below the threshold is regenerated up to
 * `AVATAR_LIKENESS_RETRIES` times, then kept for review flagged as unlike.
 */
const DEFAULT_THRESHOLD = 0.62;
const DEFAULT_RETRIES = 2;

const numberFromEnv = (
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number => {
  const value = Number(raw);
  return raw !== undefined &&
    raw.trim() !== '' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : fallback;
};

export const likenessThreshold = (
  raw: string | undefined = process.env.AVATAR_LIKENESS_THRESHOLD,
): number => numberFromEnv(raw, DEFAULT_THRESHOLD, 0, 1);

export const likenessRetries = (
  raw: string | undefined = process.env.AVATAR_LIKENESS_RETRIES,
): number => Math.round(numberFromEnv(raw, DEFAULT_RETRIES, 0, 5));

export interface ShotCheck {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly similarity: number | null;
}

/** True when the shot passes the transparency validator and, with an anchor, looks like it. */
export const shotPasses = (check: ShotCheck, threshold: number): boolean =>
  check.valid && (check.similarity === null || check.similarity >= threshold);

/** Better of two attempts: valid beats invalid, then the most alike. */
export const betterShot = <T extends ShotCheck>(
  current: T | null,
  next: T,
): T => {
  if (!current) return next;
  if (current.valid !== next.valid) return next.valid ? next : current;
  return (next.similarity ?? 0) > (current.similarity ?? 0) ? next : current;
};

const REASON_TEXT: Record<string, string> = {
  border: 'quedan píxeles en el borde',
  frame_line: 'parece tener un marco',
  background_leftovers: 'quedan restos del fondo',
  subject_cut: 'el personaje sale cortado',
  unlike: 'se parece poco al ancla',
};

/** Spanish summary of why a shot needs a look, for the review card. */
export const reviewWarning = (
  check: ShotCheck,
  threshold: number,
): string | null => {
  const reasons = [...check.reasons];
  if (check.similarity !== null && check.similarity < threshold)
    reasons.push('unlike');
  if (reasons.length === 0) return null;
  return `Revisa: ${reasons.map(reason => REASON_TEXT[reason] ?? reason).join(', ')}.`;
};
