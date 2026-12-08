import { renderFailureCopy as COPY } from '../i18n/renderFailure.es';

export type RenderFailureKind = 'interrupted' | 'voice' | 'timeout' | 'missingFile' | 'disk' | 'engine' | 'unknown';

const RULES: ReadonlyArray<[RenderFailureKind, RegExp]> = [
  // The recovery writes this one in Spanish; it must win over the engine fallback.
  ['interrupted', /interrumpi|interrupted/i],
  ['disk', /ENOSPC|no space left/i],
  ['timeout', /timed? ?out|ETIMEDOUT|SIGKILL|SIGTERM/i],
  ['voice', /edge-tts|\btts\b|narration|voice/i],
  ['missingFile', /ENOENT|no such file|not found|missing (asset|background|music|image)/i],
  ['engine', /ffmpeg|ffprobe|MISSING_VIDEO_ARTIFACT|exited with code/i],
];

/** Which family a raw engine reason belongs to; the worker writes them in English. */
export const renderFailureKind = (reason: string | null | undefined): RenderFailureKind => {
  if (!reason?.trim()) return 'unknown';
  return RULES.find(([, pattern]) => pattern.test(reason))?.[0] ?? 'engine';
};

/** What to tell the user, plus the raw reason for a collapsible detail. */
export const renderFailureMessage = (
  reason: string | null | undefined,
): { message: string; detail: string | null } => ({
  message: COPY[renderFailureKind(reason)],
  detail: reason?.trim() ? reason.trim() : null,
});
