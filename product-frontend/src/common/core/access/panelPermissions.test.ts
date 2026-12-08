import { describe, expect, it } from 'vitest';
import {
  ALL_PANEL_ROLES,
  LOGIN_PATH,
  PANELS,
  PANEL_MIDDLEWARE_MATCHERS,
  UNAUTHORIZED_PATH,
  assertMiddlewareMatcherIsInSync,
  canAccessPanel,
  getPanelConfig,
  getPanelIdByPath,
  getPanelsForRole,
  getPostLoginRedirectPath,
  normalizePanelRole,
} from './panelPermissions';
import { USER_ROLES, type PanelId } from './types';

const PANEL_IDS: PanelId[] = ['root', 'admin', 'manager', 'auditor'];

/** Valores que un backend nuevo o un token corrupto podrían traer. */
const UNKNOWN_ROLES = [
  'SUPERADMIN',
  'BILLING',
  'SUPPORT',
  'OWNER',
  'STAFF',
  'ANONYMOUS',
  'NONE',
  '',
  '   ',
  'ROOT ADMIN',
  'ROO T',
  '__proto__',
  'constructor',
];

describe('normalizePanelRole', () => {
  it.each([...USER_ROLES])('reconoce el rol conocido %s', role => {
    expect(normalizePanelRole(role)).toBe(role);
  });

  it.each(['root', 'Root', '  admin  ', 'log_manager'])(
    'normaliza mayúsculas y espacios: %s',
    role => {
      expect(normalizePanelRole(role)).toBe(role.trim().toUpperCase());
    },
  );

  it.each(UNKNOWN_ROLES)('devuelve null para el rol desconocido %p', role => {
    expect(normalizePanelRole(role)).toBeNull();
  });

  it.each([null, undefined, 42, {}, [], true])(
    'devuelve null para el valor no-string %p',
    value => {
      expect(normalizePanelRole(value)).toBeNull();
    },
  );
});

describe('FAIL-CLOSED: un rol desconocido no entra en NINGÚN panel', () => {
  // REGRESIÓN: antes `normalizePanelRole` degradaba lo desconocido a `GUEST`,
  // y `GUEST` figura en la matriz de `/admin` ⇒ cualquier rol nuevo del backend
  // (o un `role` manipulado en el token) entraba al panel de administración.
  it.each(UNKNOWN_ROLES)('el rol %p no accede a ningún panel', role => {
    for (const panelId of PANEL_IDS) {
      expect(canAccessPanel(panelId, role)).toBe(false);
    }
    expect(getPanelsForRole(role)).toEqual([]);
  });

  it('específicamente, un rol desconocido NO entra en /admin', () => {
    expect(canAccessPanel('admin', 'SUPERADMIN')).toBe(false);
    expect(canAccessPanel('admin', 'GUEST')).toBe(true); // GUEST sí, por diseño
  });

  it.each([null, undefined, ''])(
    'la ausencia de rol (%p) tampoco abre ningún panel',
    role => {
      for (const panelId of PANEL_IDS) {
        expect(canAccessPanel(panelId, role)).toBe(false);
      }
    },
  );

  it('un panel inexistente se deniega incluso para un rol válido', () => {
    expect(canAccessPanel('billing' as PanelId, 'ADMIN')).toBe(false);
  });

  it('ROOT es la única excepción: accede a un panel aunque no lo liste', () => {
    expect(canAccessPanel('billing' as PanelId, 'ROOT')).toBe(true);
  });
});

describe('matriz de acceso', () => {
  it('/root solo admite ROOT', () => {
    expect(canAccessPanel('root', 'ROOT')).toBe(true);
    for (const role of USER_ROLES.filter(r => r !== 'ROOT')) {
      expect(canAccessPanel('root', role)).toBe(false);
    }
  });

  it('/manager admite MANAGER (y ROOT por comodín)', () => {
    expect(canAccessPanel('manager', 'MANAGER')).toBe(true);
    expect(canAccessPanel('manager', 'ROOT')).toBe(true);
    expect(canAccessPanel('manager', 'ADMIN')).toBe(false);
    expect(canAccessPanel('manager', 'AUDITOR')).toBe(false);
  });

  it('/auditor admite AUDITOR y LOG_MANAGER (y ROOT)', () => {
    expect(canAccessPanel('auditor', 'AUDITOR')).toBe(true);
    expect(canAccessPanel('auditor', 'LOG_MANAGER')).toBe(true);
    expect(canAccessPanel('auditor', 'ROOT')).toBe(true);
    expect(canAccessPanel('auditor', 'ADMIN')).toBe(false);
    expect(canAccessPanel('auditor', 'MANAGER')).toBe(false);
  });

  it('MANAGER no entra en /admin (tiene su propio panel)', () => {
    expect(canAccessPanel('admin', 'MANAGER')).toBe(false);
  });

  it('ROOT ve todos los paneles declarados', () => {
    expect(getPanelsForRole('ROOT')).toHaveLength(PANELS.length);
  });

  it('cada rol conocido ve exactamente los paneles que lo listan', () => {
    for (const role of USER_ROLES) {
      const visible = getPanelsForRole(role).map(p => p.id);
      for (const panel of PANELS) {
        const expected =
          role === 'ROOT' || panel.allowedRoles.includes(role);
        expect(visible.includes(panel.id)).toBe(expected);
      }
    }
  });

  it('canAccessPanel y getPanelsForRole nunca se contradicen', () => {
    for (const role of [...USER_ROLES, ...UNKNOWN_ROLES, null, undefined]) {
      const visible = new Set(getPanelsForRole(role).map(p => p.id));
      for (const panel of PANELS) {
        // ROOT tiene comodín: puede acceder a paneles que la lista ya incluye.
        expect(canAccessPanel(panel.id, role)).toBe(visible.has(panel.id));
      }
    }
  });
});

describe('coherencia de PANELS', () => {
  it('no hay ids ni paths duplicados', () => {
    expect(new Set(PANELS.map(p => p.id)).size).toBe(PANELS.length);
    expect(new Set(PANELS.map(p => p.path)).size).toBe(PANELS.length);
  });

  it('todos los paths son absolutos y sin barra final', () => {
    for (const panel of PANELS) {
      expect(panel.path).toMatch(/^\/[a-z-]+$/);
    }
  });

  it('todos los roles listados en la matriz son roles conocidos', () => {
    for (const panel of PANELS) {
      for (const role of panel.allowedRoles) {
        expect(USER_ROLES).toContain(role);
      }
    }
  });

  it('ningún panel se queda sin roles (un panel inaccesible es un bug)', () => {
    for (const panel of PANELS) {
      expect(panel.allowedRoles.length).toBeGreaterThan(0);
    }
  });

  it('todo rol conocido tiene al menos un panel (nadie queda sin destino)', () => {
    for (const role of USER_ROLES) {
      expect(getPanelsForRole(role).length).toBeGreaterThan(0);
    }
  });

  it('getPanelConfig resuelve por id y devuelve undefined si no existe', () => {
    expect(getPanelConfig('root')?.path).toBe('/root');
    expect(getPanelConfig('billing' as PanelId)).toBeUndefined();
  });

  it('ALL_PANEL_ROLES es la lista canónica de roles', () => {
    expect(ALL_PANEL_ROLES).toEqual(USER_ROLES);
  });
});

describe('getPanelIdByPath', () => {
  it.each([
    ['/root', 'root'],
    ['/root/', 'root'],
    ['/root/stats', 'root'],
    ['/app/profile', 'admin'],
    ['/manager', 'manager'],
    ['/auditor/logs/42', 'auditor'],
  ])('%s → panel %s', (pathname, expected) => {
    expect(getPanelIdByPath(pathname)).toBe(expected);
  });

  it.each(['/', '/login', '/unauthorized', '/rootless', '/admins', '/adminx'])(
    'no reclama %s (evita capturar rutas con prefijo parecido)',
    pathname => {
      expect(getPanelIdByPath(pathname)).toBeNull();
    },
  );
});

describe('getPostLoginRedirectPath', () => {
  it.each([
    ['ROOT', '/root'],
    ['MANAGER', '/manager'],
    ['AUDITOR', '/auditor'],
    ['LOG_MANAGER', '/auditor'],
    ['ADMIN', '/app'],
    ['MODERATOR', '/app'],
    ['CLIENT', '/app'],
    ['GUEST', '/app'],
    ['EDITOR', '/app'],
    ['VIEWER', '/app'],
    ['DEVELOPER', '/app'],
  ])('%s aterriza en %s', (role, expected) => {
    expect(getPostLoginRedirectPath(role)).toBe(expected);
  });

  it('FAIL-CLOSED: un rol desconocido va a /unauthorized, no a un panel', () => {
    for (const role of UNKNOWN_ROLES) {
      expect(getPostLoginRedirectPath(role)).toBe(UNAUTHORIZED_PATH);
    }
  });

  it.each([null, undefined])('sin rol (%p) va a /unauthorized', role => {
    expect(getPostLoginRedirectPath(role)).toBe(UNAUTHORIZED_PATH);
  });

  it('acepta el rol con otra capitalización', () => {
    expect(getPostLoginRedirectPath('root')).toBe('/root');
  });

  it('el destino de cada rol es un panel al que ese rol puede entrar', () => {
    for (const role of USER_ROLES) {
      const destination = getPostLoginRedirectPath(role);
      const panelId = getPanelIdByPath(destination);
      expect(panelId).not.toBeNull();
      expect(canAccessPanel(panelId as PanelId, role)).toBe(true);
    }
  });

  it('las rutas de login y unauthorized no son paneles protegidos', () => {
    expect(getPanelIdByPath(LOGIN_PATH)).toBeNull();
    expect(getPanelIdByPath(UNAUTHORIZED_PATH)).toBeNull();
  });
});

describe('assertMiddlewareMatcherIsInSync', () => {
  it('los matchers derivados cubren todos los paneles', () => {
    expect([...PANEL_MIDDLEWARE_MATCHERS].sort()).toEqual(
      PANELS.map(p => `${p.path}/:path*`).sort(),
    );
  });

  it('acepta el matcher correcto en cualquier orden', () => {
    expect(() =>
      assertMiddlewareMatcherIsInSync([...PANEL_MIDDLEWARE_MATCHERS].reverse()),
    ).not.toThrow();
  });

  it('lanza si falta un panel en el matcher', () => {
    expect(() =>
      assertMiddlewareMatcherIsInSync(PANEL_MIDDLEWARE_MATCHERS.slice(1)),
    ).toThrow(/divergido/);
  });

  it('lanza si el matcher declara una ruta de más', () => {
    expect(() =>
      assertMiddlewareMatcherIsInSync([
        ...PANEL_MIDDLEWARE_MATCHERS,
        '/billing/:path*',
      ]),
    ).toThrow(/divergido/);
  });

  it('el mensaje de error dice qué se esperaba y qué se declaró', () => {
    expect(() => assertMiddlewareMatcherIsInSync([])).toThrow(
      /Esperado:[\s\S]*Declarado:/,
    );
  });
});
