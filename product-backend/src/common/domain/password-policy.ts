/**
 * Política central de contraseñas. Punto único de verdad para el coste de
 * bcrypt y para los requisitos de fortaleza. Capa `domain`: sin dependencias
 * de framework ni de class-validator (los DTOs consumen estas constantes).
 */

/** Coste de bcrypt para TODO hasheo de contraseñas del sistema. */
export const BCRYPT_ROUNDS = 12;

/** Longitud mínima/máxima admitida para una contraseña en claro. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Complejidad exigida: minúscula + mayúscula + dígito + símbolo, sin espacios
 * al principio ni al final y dentro del rango de longitud admitido.
 */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])\S[\s\S]{10,126}\S$/;

export const STRONG_PASSWORD_MESSAGE =
  'La contraseña debe tener al menos 12 caracteres e incluir minúscula, mayúscula, dígito y símbolo.';

/**
 * Hash bcrypt (coste 12) de un valor aleatorio que no corresponde a ninguna
 * cuenta. Se compara contra él cuando el usuario no existe para que el login
 * tarde lo mismo exista o no la cuenta (mitigación de timing attack).
 */
export const DECOY_PASSWORD_HASH =
  '$2b$12$v77xNhzgRucrj4gPF2iS/uEwWlJcx5dgs.jPUYFqcm7Niizj2DW7S';

/** Comprobación pura (sin bcrypt) de que una contraseña cumple la política. */
export function isStrongPassword(value: string): boolean {
  if (typeof value !== 'string') return false;
  if (value.length < MIN_PASSWORD_LENGTH) return false;
  if (value.length > MAX_PASSWORD_LENGTH) return false;
  return STRONG_PASSWORD_REGEX.test(value);
}

/**
 * Heurística pura (sin bcrypt): detecta si un string parece hash bcrypt ($2a/$2b/$2y + coste + salt+hash).
 */
export function looksLikeBcryptHash(value: string): boolean {
  if (!value || value.length < 59) return false;
  return /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value);
}
