/** Respuestas críticas del panel manager (alineadas con el backend). */
export type EmailVerifiedStatusDto = {
  email: string;
  isEmailVerified: boolean;
};

export type VerifyEmailResponseDto = {
  error?: boolean;
  message?: string;
};
