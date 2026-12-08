import { createQueryKeys } from '@/common/api/query-keys';
import { CURRENT_USER_QUERY_KEY } from '@/common/api/session.query-keys';

/**
 * Claves del panel manager, construidas con la factoría común.
 *
 * `currentUser()` apunta DELIBERADAMENTE a la clave compartida de sesión: el
 * usuario actual es el mismo dato para los 4 paneles, así que debe vivir en una
 * sola entrada de caché (antes `['manager','current-user']` convivía con otras
 * tres rutas al mismo endpoint y se invalidaban por separado).
 */
export const managerQueryKeys = {
  ...createQueryKeys('manager', ['profile']),
  currentUser: () => CURRENT_USER_QUERY_KEY,
};
