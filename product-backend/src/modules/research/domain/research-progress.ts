export type ProgressState = 'running' | 'done' | 'failed' | 'info';

/** One thing the research run did, shown live in the workshop. */
export interface ProgressStep {
  id: number;
  label: string;
  state: ProgressState;
  detail: string | null;
  startedAt: string;
  endedAt: string | null;
}

const STATES: readonly ProgressState[] = ['running', 'done', 'failed', 'info'];
export const MAX_PROGRESS_STEPS = 60;

export function parseProgress(value: unknown): ProgressStep[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): ProgressStep[] => {
    if (!item || typeof item !== 'object') return [];
    const step = item as Record<string, unknown>;
    if (
      typeof step.id !== 'number' ||
      typeof step.label !== 'string' ||
      typeof step.startedAt !== 'string' ||
      !STATES.includes(step.state as ProgressState)
    )
      return [];
    return [
      {
        id: step.id,
        label: step.label,
        state: step.state as ProgressState,
        detail: typeof step.detail === 'string' ? step.detail : null,
        startedAt: step.startedAt,
        endedAt: typeof step.endedAt === 'string' ? step.endedAt : null,
      },
    ];
  });
}

/** Host of a link without `www.`, or the text itself when it is not a link. */
export function shortSourceName(url: string | null, title: string): string {
  if (url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // Not a URL: fall back to the title.
    }
  }
  return title.length > 60 ? `${title.slice(0, 60)}…` : title;
}
