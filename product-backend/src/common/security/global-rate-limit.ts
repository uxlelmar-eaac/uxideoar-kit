/**
 * Global per-client window for every endpoint without its own limit.
 *
 * It used to be 60 per minute: one studio screen fires a dozen reads (session,
 * theme, sidebar, lists, progress), so a user browsing at a normal pace got
 * 429 on `/users/me` within a minute and the panel guard sent them to login.
 * Login, password and costly endpoints keep their own, much stricter windows.
 */
export const DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE = 600;

export function globalRateLimitPerMinute(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  const configured = Number((env.RATE_LIMIT_PER_MINUTE ?? '').trim());
  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_GLOBAL_RATE_LIMIT_PER_MINUTE;
}
