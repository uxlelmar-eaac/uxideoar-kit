/**
 * Self sign-up is off unless the operator opts in: every account renders on
 * this server's CPU, disk and GPU, so by default only ROOT invites users.
 */
export function isSelfRegistrationEnabled(
  raw: string | undefined = process.env.AUTH_REGISTRATION_ENABLED,
): boolean {
  return raw?.trim().toLowerCase() === 'true';
}
