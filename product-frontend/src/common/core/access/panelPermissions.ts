/**
 * Matriz de acceso a paneles: ROOT, Admin (staff), Manager y Auditoría.
 *
 * Regla del sistema: FAIL-CLOSED. Un rol que este front no conoce NO obtiene
 * acceso a nada. Antes se degradaba silenciosamente a `GUEST`, y como `GUEST`
 * figura en la matriz de `/admin`, cualquier rol nuevo del backend (o un valor
 * corrupto en el token) entraba en el panel de administración.
 */
import { USER_ROLES, isPanelRole, type PanelConfig, type PanelId, type PanelRole } from './types';

export const PANELS: PanelConfig[] = [
  {
    id: 'root',
    path: '/root',
    name: 'Super Administración',
    description: 'Gestión de usuarios y estadísticas (solo ROOT)',
    allowedRoles: ['ROOT'],
  },
  {
    id: 'manager',
    path: '/manager',
    name: 'Panel Manager',
    description: 'Área de gestión para el rol Manager',
    allowedRoles: ['MANAGER'],
  },
  {
    id: 'admin',
    path: '/app',
    name: 'Mi estudio',
    description: 'Área autenticada de la plataforma (cliente, editor, admin)',
    // `GUEST` y `CLIENT` están aquí a propósito: es el área autenticada por
    // defecto y su landing post-login. Ya NO es el cajón de sastre de los roles
    // desconocidos, porque `normalizePanelRole` devuelve `null` para esos.
    allowedRoles: [
      'ROOT',
      'ADMIN',
      'MODERATOR',
      'EDITOR',
      'VIEWER',
      'DEVELOPER',
      'CLIENT',
      'GUEST',
    ],
  },
  {
    id: 'auditor',
    path: '/auditor',
    name: 'Auditoría',
    description: 'Logs y trazabilidad (AUDITOR, LOG_MANAGER o ROOT)',
    allowedRoles: ['ROOT', 'AUDITOR', 'LOG_MANAGER'],
  },
];

const panelById = new Map<PanelId, PanelConfig>(PANELS.map(p => [p.id, p]));

/**
 * Patrones del `matcher` del middleware, derivados de `PANELS`.
 *
 * OJO: Next exige que `export const config` del middleware sea estáticamente
 * analizable, así que allí la lista se escribe literal. Esta constante existe
 * para poder comprobar en tiempo de módulo que ambas no han divergido
 * (`assertMiddlewareMatcherIsInSync`).
 */
export const PANEL_MIDDLEWARE_MATCHERS: readonly string[] = PANELS.map(
  p => `${p.path.replace(/\/$/, '')}/:path*`,
);

/**
 * Falla si el `matcher` literal del middleware deja de cubrir exactamente los
 * paneles declarados en `PANELS`. Se invoca al importar el middleware, así que
 * en desarrollo el error salta en el primer arranque.
 *
 * En producción NO lanza: una divergencia deja una ruta sin filtro en el Edge
 * (que siguen cubriendo `PanelGuard` y el backend), y tirar todo el sitio sería
 * peor que registrar el fallo.
 */
export function assertMiddlewareMatcherIsInSync(matcher: readonly string[]): void {
  const expected = [...PANEL_MIDDLEWARE_MATCHERS].sort();
  const actual = [...matcher].sort();
  const equal =
    expected.length === actual.length && expected.every((v, i) => v === actual[i]);
  if (equal) return;

  const message =
    '[access] El matcher del middleware y PANELS han divergido. ' +
    `Esperado: ${JSON.stringify(expected)}. Declarado: ${JSON.stringify(actual)}.`;

  if (process.env.NODE_ENV === 'production') {
    console.error(message);
    return;
  }
  throw new Error(message);
}

/**
 * Normaliza un rol venido del backend o del JWT.
 * Devuelve `null` si no es un rol conocido: quien llame debe denegar el acceso.
 */
export function normalizePanelRole(role: unknown): PanelRole | null {
  if (typeof role !== 'string') return null;
  const normalized = role.trim().toUpperCase();
  return isPanelRole(normalized) ? normalized : null;
}

export function getPanelConfig(panelId: PanelId): PanelConfig | undefined {
  return panelById.get(panelId);
}

/** Paneles visibles para un rol. Rol desconocido o ausente ⇒ lista vacía. */
export function getPanelsForRole(role: PanelRole | string | null | undefined): PanelConfig[] {
  const normalizedRole = normalizePanelRole(role);
  if (!normalizedRole) return [];
  if (normalizedRole === 'ROOT') return [...PANELS];
  return PANELS.filter(p => p.allowedRoles.includes(normalizedRole));
}

/** Autorización de un panel concreto. Rol desconocido o ausente ⇒ `false`. */
export function canAccessPanel(
  panelId: PanelId,
  role: PanelRole | string | null | undefined,
): boolean {
  const normalizedRole = normalizePanelRole(role);
  if (!normalizedRole) return false;
  if (normalizedRole === 'ROOT') return true;
  const panel = panelById.get(panelId);
  return panel ? panel.allowedRoles.includes(normalizedRole) : false;
}

export function getPanelIdByPath(pathname: string): PanelId | null {
  const normalized = pathname.replace(/\/$/, '') || '/';
  for (const p of PANELS) {
    const panelPath = p.path.replace(/\/$/, '');
    if (normalized === panelPath || normalized.startsWith(panelPath + '/')) {
      return p.id;
    }
  }
  return null;
}

/** Ruta a la que se envía a quien no tiene permiso sobre lo que pidió. */
export const UNAUTHORIZED_PATH = '/unauthorized';

/** Ruta de autenticación. */
export const LOGIN_PATH = '/login';

/**
 * Pantalla inicial tras login, por cada valor de `UserRole` (Prisma).
 * El `Record<PanelRole, string>` obliga a actualizar este mapa si se añade un
 * rol nuevo a `USER_ROLES` (el compilador falla si falta alguno).
 */
const POST_LOGIN_PATH_BY_ROLE: Record<PanelRole, string> = {
  ROOT: '/root',
  ADMIN: '/app',
  MODERATOR: '/app',
  CLIENT: '/app',
  GUEST: '/app',
  MANAGER: '/manager',
  EDITOR: '/app',
  VIEWER: '/app',
  AUDITOR: '/auditor',
  DEVELOPER: '/app',
  LOG_MANAGER: '/auditor',
};

/**
 * Ruta de redirección post-login según el rol.
 * Un rol desconocido va a `/unauthorized`, no a un panel (fail-closed).
 */
export function getPostLoginRedirectPath(role: string | null | undefined): string {
  const r = normalizePanelRole(role);
  return r ? POST_LOGIN_PATH_BY_ROLE[r] : UNAUTHORIZED_PATH;
}

/** Todos los roles conocidos, para poblar selects sin duplicar literales. */
export const ALL_PANEL_ROLES: readonly PanelRole[] = USER_ROLES;
