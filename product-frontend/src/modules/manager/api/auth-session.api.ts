/**
 * Sesión: reexporta la api de `modules/auth` para no duplicar la llamada a
 * `POST /auth/logout` en cada panel. La implementación vive en
 * `@/modules/auth/api/session.api`.
 */
export { logoutQuietly, postAuthLogout } from '@/modules/auth/api/session.api';
