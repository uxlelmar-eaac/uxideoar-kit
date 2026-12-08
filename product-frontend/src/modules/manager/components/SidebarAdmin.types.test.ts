import { describe, expect, it } from 'vitest';
import {
  SIDEBAR_MOBILE_POSITIONS,
  SIDEBAR_POSITIONS,
  isSidebarNavActive,
  isSidebarPosition,
  normalizeSidebarOrder,
} from './SidebarAdmin.types';

describe('isSidebarPosition', () => {
  it.each(SIDEBAR_POSITIONS)('acepta la posición %s', value => {
    expect(isSidebarPosition(value)).toBe(true);
  });

  it.each(['LEFT', '', 'center', null, undefined, 42, {}, [], 'left '])(
    'rechaza el valor no-posición %p',
    value => {
      expect(isSidebarPosition(value)).toBe(false);
    },
  );

  it('las móviles son un subconjunto sin top', () => {
    expect(SIDEBAR_MOBILE_POSITIONS).toEqual(['left', 'right', 'bottom']);
    for (const position of SIDEBAR_MOBILE_POSITIONS) {
      expect(SIDEBAR_POSITIONS).toContain(position);
    }
  });
});

describe('normalizeSidebarOrder', () => {
  it('acepta hrefs internos únicos con tope 100', () => {
    expect(normalizeSidebarOrder(['/a', '/b', '/a', '/c'])).toEqual([
      '/a',
      '/b',
      '/c',
    ]);
    const long = Array.from({ length: 150 }, (_, i) => `/r${i}`);
    expect(normalizeSidebarOrder(long)).toHaveLength(100);
  });

  it('filtra hrefs que no empiezan por /', () => {
    expect(
      normalizeSidebarOrder(['/a', 'https://x.test', '', '/b']),
    ).toEqual(['/a', '/b']);
  });

  it.each([null, undefined, {}, 'x', ['/a', 42], [null]])(
    'devuelve null para el valor inválido %p',
    value => {
      expect(normalizeSidebarOrder(value)).toBeNull();
    },
  );
});

describe('isSidebarNavActive', () => {
  it('la raíz de panel solo activa en exacto (no hereda a sus páginas)', () => {
    expect(isSidebarNavActive('/app', '/app')).toBe(true);
    expect(isSidebarNavActive('/app/profile', '/app')).toBe(false);
    expect(isSidebarNavActive('/root/stats', '/root')).toBe(false);
  });

  it('las rutas profundas activan por prefijo', () => {
    expect(isSidebarNavActive('/root/stats', '/root/stats')).toBe(true);
    expect(isSidebarNavActive('/root/stats/extra', '/root/stats')).toBe(true);
    expect(isSidebarNavActive('/other', '/root/stats')).toBe(false);
  });

  it('no confunde prefijos de nombre (/administrator no es /admin)', () => {
    expect(isSidebarNavActive('/administrator', '/app')).toBe(false);
    expect(isSidebarNavActive('/adminx/profile', '/app')).toBe(false);
  });

  it('highlightActive: false nunca activa', () => {
    expect(isSidebarNavActive('/app/profile', '/app/profile', false)).toBe(
      false,
    );
    expect(
      isSidebarNavActive('/app/profile', '/app/profile', undefined),
    ).toBe(true);
  });
});
