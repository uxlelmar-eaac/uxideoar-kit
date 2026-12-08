/**
 * Verificación de email.
 *
 * MIGRACIÓN DE CONTRATO: `GET /users/email-verified/:email` ahora exige ROOT.
 * El endpoint self-service es `GET /users/me/email-verified`.
 *
 * Rate limits del backend:
 *  - `POST /users/request-email-verification`: 3 / 15 min
 *  - `POST /users/verify-email`:               10 / 15 min
 * Ambos responden 429 al superarlos.
 */
import { ApiError } from '@/common/api/ApiError';
import { getOwnEmailVerified } from '@/common/api/current-user.api';
import { httpClient } from '@/common/api/HttpClient';
import {
  EMAIL_VERIFICATION_CODE_MESSAGE,
  isValidEmailVerificationCode,
} from '@/common/api/password-policy';
import type { EmailVerifiedStatusDto, VerifyEmailResponseDto } from '../types/manager.dto';

/** `GET /users/me/email-verified` — estado del email de la sesión actual. */
export async function getOwnEmailVerifiedStatus(): Promise<EmailVerifiedStatusDto> {
  return getOwnEmailVerified();
}

/** `POST /users/request-email-verification` (público, 3 / 15 min). */
export async function postRequestEmailVerification(email: string): Promise<void> {
  await httpClient.postPublic('/users/request-email-verification', { email });
}

/**
 * `POST /users/verify-email` (público, 10 / 15 min).
 *
 * El `code` debe ser EXACTAMENTE 6 dígitos numéricos y el body no admite
 * campos extra (el backend responde 400). Se valida antes de salir a red para
 * no quemar cuota de rate limit con códigos obviamente mal formados.
 */
export async function postVerifyEmail(
  email: string,
  code: string,
): Promise<VerifyEmailResponseDto> {
  const normalizedCode = code.trim();
  if (!isValidEmailVerificationCode(normalizedCode)) {
    throw new ApiError({
      statusCode: 400,
      error: 'Bad Request',
      message: EMAIL_VERIFICATION_CODE_MESSAGE,
    });
  }

  return httpClient.postPublic<VerifyEmailResponseDto>('/users/verify-email', {
    email,
    code: normalizedCode,
  });
}
