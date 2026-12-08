import type { UserRole } from '../../auth/domain/user-role.type';

/** Rol presente y no está en la lista permitida (p. ej. PATCH con `role` opcional). */
export function isOptionalRoleInvalid(
  role: string | undefined,
  allowedList: readonly UserRole[],
): boolean {
  if (role == null || role === '') return false;
  return !allowedList.includes(role as UserRole);
}

/** Falta rol o no está en la lista (p. ej. cambio de rol obligatorio). */
export function isRequiredRoleInvalid(
  role: string | undefined,
  allowedList: readonly UserRole[],
): boolean {
  if (role == null || role === '') return true;
  return !allowedList.includes(role as UserRole);
}

/** Comparación de emails insensible a mayúsculas: evita saltarse la protección con `ROOT@x.com`. */
function sameEmail(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** ¿El usuario es el ROOT primario (el del seed obligatorio)? */
export function isPrimaryRoot(
  user: { email: string },
  primaryRootEmail: string | undefined,
): boolean {
  return sameEmail(user.email, primaryRootEmail);
}

export function isPrimaryRootProtectedDelete(
  user: { role: string; email: string },
  primaryRootEmail: string | undefined,
): boolean {
  return user.role === 'ROOT' && isPrimaryRoot(user, primaryRootEmail);
}

export function isPrimaryRootRoleChangeForbidden(
  user: { email: string },
  primaryRootEmail: string | undefined,
  newRole: string,
): boolean {
  return isPrimaryRoot(user, primaryRootEmail) && newRole !== 'ROOT';
}

/**
 * Cambiar el email del ROOT primario lo desvincularía de `SUR_SEED_EMAIL`, y a
 * partir de ese momento NINGUNA protección volvería a reconocerlo: sería
 * degradable y borrable. Se prohíbe.
 */
export function isPrimaryRootEmailChangeForbidden(
  user: { email: string },
  primaryRootEmail: string | undefined,
  newEmail: string | undefined,
): boolean {
  if (newEmail == null || newEmail === '') return false;
  return (
    isPrimaryRoot(user, primaryRootEmail) && !sameEmail(newEmail, user.email)
  );
}
