import { randomInt } from 'crypto';

export type VerificationEligibility = 'missing' | 'deleted' | 'ok';

export function canUserReceiveVerification(
  user: { isDeleted: boolean } | null,
): VerificationEligibility {
  if (!user) return 'missing';
  if (user.isDeleted) return 'deleted';
  return 'ok';
}

/** Máximo de intentos por código de verificación antes de invalidarlo (anti fuerza bruta). */
export const MAX_VERIFICATION_ATTEMPTS = 5;

export function generateSixDigitVerificationCode(): string {
  return randomInt(100000, 1000000).toString();
}

export function verificationCodeExpiresAt(
  expiresInMinutes: number,
  nowMs: number = Date.now(),
): Date {
  return new Date(nowMs + expiresInMinutes * 60 * 1000);
}
