import type { BadgeTone } from './Badge';

/**
 * Maps job, stage and project states from any module to a badge tone.
 * Keys are lower-case so `RUNNING` (render jobs) and `running` (stages) share one entry.
 */
const STATUS_TONES: Record<string, BadgeTone> = {
  queued: 'neutral',
  pending: 'neutral',
  waiting: 'warning',
  running: 'info',
  active: 'info',
  succeeded: 'success',
  done: 'success',
  completed: 'success',
  failed: 'danger',
  error: 'danger',
  cancelled: 'neutral',
  skipped: 'neutral',
  archived: 'neutral',
};

const IN_PROGRESS = new Set(['running', 'active']);

export function statusTone(status: string): BadgeTone {
  return STATUS_TONES[status.toLowerCase()] ?? 'neutral';
}

/** True for states that are still moving, so the badge can animate its dot. */
export function isStatusInProgress(status: string): boolean {
  return IN_PROGRESS.has(status.toLowerCase());
}
