import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  decodeAccessJwtPayload,
} from './common/core/access/accessTokenCookie';
import { isKitLocalMode } from './common/core/access/kitLocalMode';
import {
  assertMiddlewareMatcherIsInSync,
  canAccessPanel,
  getPanelIdByPath,
  LOGIN_PATH,
  normalizePanelRole,
  UNAUTHORIZED_PATH,
} from './common/core/access/panelPermissions';

/**
 * Protección de rutas por rol a nivel de servidor (Edge), ANTES de hidratar.
 * Evita el "flash" de paneles privados que ocurría con el guard solo en cliente.
 *
 * ALCANCE Y LÍMITES
 * -----------------
 * 1. Esto es defensa en profundidad para UX/enrutado. La autorización REAL la
 *    impone el backend en cada request (verifica la firma del JWT). Aquí el rol
 *    se LEE del token SIN verificar la firma (el secreto no vive en el front),
 *    lo cual basta para decidir a qué pantalla enviar, pero no es una barrera
 *    de seguridad: un token falsificado pasaría este filtro y sería rechazado
 *    por el backend en la primera llamada.
 *
 * 2. REQUISITO DE TOPOLOGÍA: la cookie `access_token` debe ser visible para el
 *    dominio desde el que se sirve este front. El backend la emite con
 *    `sameSite: 'lax'` y `path: '/'`, así que:
 *      - front y back bajo el MISMO dominio registrable (p. ej. `app.ejemplo.com`
 *        y `api.ejemplo.com` con `domain=.ejemplo.com`)  ->  funciona;
 *      - back en un dominio registrable DISTINTO (p. ej. front en `ejemplo.com`
 *        y api en `otro-host.dev`)  ->  el middleware NUNCA verá la cookie y
 *        redirigirá siempre a /login. En esa topología hay que desactivar este
 *        middleware y confiar solo en `PanelGuard` (cliente) + backend.
 *    La cookie `refresh_token` es `sameSite: 'strict'` con `path: '/auth'`: el
 *    middleware no la ve ni la necesita.
 *
 * 3. ACCESS CADUCADO: si la cookie sigue presente pero el JWT ya expiró, se
 *    deja pasar el shell. `HttpClient` renueva con `/auth/refresh` en el primer
 *    401. Redirigir a /login aquí mataba sesiones con refresh aún válido.
 */

function redirectToLogin(req: NextRequest): NextResponse {
  const url = req.nextUrl.clone();
  url.pathname = LOGIN_PATH;
  // El antiguo `?redirect=` no lo consumía nadie: /login siempre mandaba al
  // panel por defecto del rol. Se elimina en vez de dejar un parámetro muerto
  // (y una superficie de open redirect) en todas las URLs de login.
  url.search = '';
  return NextResponse.redirect(url);
}

function redirectToUnauthorized(req: NextRequest): NextResponse {
  const url = req.nextUrl.clone();
  url.pathname = UNAUTHORIZED_PATH;
  url.search = '';
  return NextResponse.redirect(url);
}

export function middleware(req: NextRequest): NextResponse {
  const panelId = getPanelIdByPath(req.nextUrl.pathname);
  if (!panelId) return NextResponse.next();

  // Kit local: sin cookie; el backend adjunta el usuario seed en cada API call.
  if (isKitLocalMode()) return NextResponse.next();

  const token = req.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return redirectToLogin(req);

  const payload = decodeAccessJwtPayload(token);
  if (!payload) return redirectToLogin(req);

  // Rol desconocido ⇒ `null` ⇒ `canAccessPanel` deniega (fail-closed).
  // Un `exp` caducado NO redirige a login: la cookie sobrevive con la vida del
  // refresh y el cliente renueva en el primer 401.
  const role = normalizePanelRole(payload.role);
  if (!canAccessPanel(panelId, role)) return redirectToUnauthorized(req);

  return NextResponse.next();
}

/**
 * Next exige que este `matcher` sea estáticamente analizable, así que se
 * escribe literal. La lista de paneles vive en `panelPermissions.ts`: el
 * `assert` de abajo revienta en tiempo de módulo si ambas divergen (p. ej. al
 * añadir un panel nuevo y olvidar el matcher).
 */
const PANEL_MATCHER = [
  '/root/:path*',
  '/manager/:path*',
  '/app/:path*',
  '/auditor/:path*',
] as const;

assertMiddlewareMatcherIsInSync(PANEL_MATCHER);

export const config = {
  matcher: ['/root/:path*', '/manager/:path*', '/app/:path*', '/auditor/:path*'],
};
