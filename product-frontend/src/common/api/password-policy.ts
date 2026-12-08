/**
 * Política de contraseñas del cliente.
 *
 * ESPEJO EXACTO de la política de contraseñas del backend.
 * Si allí cambian los requisitos, hay que cambiarlos aquí: la validación de
 * cliente solo sirve para dar feedback inmediato; la que manda es la del
 * backend (que responde 400 con `details` si no se cumple).
 */

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** Minúscula + mayúscula + dígito + símbolo, sin espacios al inicio ni al final. */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])\S[\s\S]{10,126}\S$/;

export const PASSWORD_POLICY_MESSAGE =
  'La contraseña debe tener al menos 12 caracteres e incluir minúscula, mayúscula, dígito y símbolo.';

/** Requisitos sueltos, para pintar una lista de comprobación en el formulario. */
export const PASSWORD_POLICY_RULES: readonly string[] = [
  'Mínimo 12 caracteres (máximo 128).',
  'Al menos una letra minúscula.',
  'Al menos una letra mayúscula.',
  'Al menos un dígito.',
  'Al menos un símbolo.',
  'Sin espacios al principio ni al final.',
];

export function isStrongPassword(value: string): boolean {
  if (typeof value !== 'string') return false;
  if (value.length < MIN_PASSWORD_LENGTH) return false;
  if (value.length > MAX_PASSWORD_LENGTH) return false;
  return STRONG_PASSWORD_REGEX.test(value);
}

/** Devuelve el motivo del rechazo, o `null` si la contraseña es válida. */
export function validatePassword(value: string): string | null {
  return isStrongPassword(value) ? null : PASSWORD_POLICY_MESSAGE;
}

/**
 * Valida un cambio de contraseña completo (nueva + confirmación).
 * Devuelve el primer error encontrado o `null`.
 */
export function validatePasswordChange(input: {
  newPassword: string;
  confirmNewPassword: string;
}): string | null {
  if (input.newPassword !== input.confirmNewPassword) {
    return 'Las contraseñas no coinciden.';
  }
  return validatePassword(input.newPassword);
}

/** El código de verificación de email debe ser exactamente 6 dígitos. */
export const EMAIL_VERIFICATION_CODE_REGEX = /^\d{6}$/;

export const EMAIL_VERIFICATION_CODE_MESSAGE =
  'El código de verificación debe tener exactamente 6 dígitos.';

export function isValidEmailVerificationCode(code: string): boolean {
  return typeof code === 'string' && EMAIL_VERIFICATION_CODE_REGEX.test(code);
}
