/**
 * The password was right, but the account is serving a brute-force lock.
 *
 * It exists so the owner is told the truth instead of a misleading "invalid
 * credentials": it is only thrown after the password already matched, so it
 * cannot be used to discover which emails are registered.
 */
export class AccountLockedError extends Error {
  readonly remainingMinutes: number;

  constructor(readonly until: Date) {
    const remainingMs = Math.max(0, until.getTime() - Date.now());
    const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
    super(`La cuenta está bloqueada por intentos fallidos. Intenta de nuevo en ${minutes} minuto(s).`);
    this.name = 'AccountLockedError';
    this.remainingMinutes = minutes;
  }
}
