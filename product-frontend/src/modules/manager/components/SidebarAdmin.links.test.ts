import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));

import type { Client } from '@/modules/auth/types/client.types';
import {
  buildSidebarLinks,
  groupSidebarLinks,
  orderSidebarLinks,
} from './SidebarAdmin.links';
import type { NavigationLink } from './SidebarAdmin.types';

const ADMIN_ROUTES = { base: '/app', profile: '/app/profile' } as const;
const ROOT_ROUTES = {
  base: '/root',
  profile: '/app/profile',
  stats: '/root/stats',
} as const;

const clientOf = (role: string): Client =>
  ({ role, email: 'a@x.test' }) as unknown as Client;

const hrefs = (links: NavigationLink[]) => links.map(link => link.href);

describe('buildSidebarLinks', () => {
  it('admin sin cliente: Inicio + Perfil, sin Panel ROOT', () => {
    const links = buildSidebarLinks(ADMIN_ROUTES, null);
    // El orden plano es el de construcción; los grupos del menú reordenan después.
    expect(hrefs(links)).toEqual([
      '/app',
      '/app/profile',
      '/app/marca',
      '/app/studio/investigacion',
      '/app/studio/guion',
      '/app/studio/voz-y-musica',
      '/app/studio/escenas',
      '/app/avatares',
      '/app/presentadores',
      '/app/subtitulos',
      '/app/studio/videos',
      '/app/assets',
      '/app/ai',
    ]);
  });

  it('marca Perfil con highlightActive: false', () => {
    const perfil = buildSidebarLinks(ADMIN_ROUTES, null).find(
      link => link.href === '/app/profile',
    );
    expect(perfil?.highlightActive).toBe(false);
  });

  it('ROOT fuera de /root suma Panel ROOT en plataforma (sin duplicar base)', () => {
    const links = buildSidebarLinks(ADMIN_ROUTES, clientOf('ROOT'));
    const rootLink = links.find(link => link.href === '/root');
    expect(rootLink?.label).toBe('Panel ROOT');
    expect(rootLink?.group).toBe('plataforma');
    // Saltos al resto de paneles permitidos (ex-drawer ViewDashboards).
    expect(hrefs(links)).toEqual(
      expect.arrayContaining(['/root', '/manager', '/auditor']),
    );
    expect(hrefs(links).filter(href => href === '/app')).toHaveLength(1);
  });

  it('ROOT dentro de /root no duplica el Inicio y suma el resto de paneles', () => {
    const links = buildSidebarLinks(ROOT_ROUTES, clientOf('root'));
    expect(hrefs(links)).toEqual([
      '/root',
      '/app/profile',
      '/root/stats',
      '/root/access',
      '/root/preparacion',
      '/app/marca',
      '/app/studio/investigacion',
      '/app/studio/guion',
      '/app/studio/voz-y-musica',
      '/app/studio/escenas',
      '/app/avatares',
      '/app/presentadores',
      '/app/subtitulos',
      '/app/studio/videos',
      '/root/ai',
      '/root?vista=papelera',
      '/manager',
      '/app',
      '/auditor',
    ]);
  });

  it('Preparación solo la ve ROOT dentro de /root, en plataforma', () => {
    const preparacion = buildSidebarLinks(ROOT_ROUTES, clientOf('ROOT')).find(
      link => link.href === '/root/preparacion',
    );
    expect(preparacion?.label).toBe('Preparación');
    expect(preparacion?.group).toBe('plataforma');
    expect(
      hrefs(buildSidebarLinks(ROOT_ROUTES, clientOf('ADMIN'))),
    ).not.toContain('/root/preparacion');
  });

  it('la Papelera solo existe en /root, sin highlight y en producto', () => {
    const papelera = buildSidebarLinks(ROOT_ROUTES, clientOf('ROOT')).find(
      link => link.href === '/root?vista=papelera',
    );
    expect(papelera?.label).toBe('Papelera');
    expect(papelera?.highlightActive).toBe(false);
    expect(papelera?.group).toBe('producto');
    expect(
      buildSidebarLinks(ADMIN_ROUTES, clientOf('ROOT')).some(link =>
        link.href.includes('papelera'),
      ),
    ).toBe(false);
  });

  it('rol no-ROOT solo suma sus paneles permitidos (ADMIN ve Panel)', () => {
    const links = buildSidebarLinks(ROOT_ROUTES, clientOf('ADMIN'));
    expect(
      links.filter(link => link.label === 'Panel ROOT'),
    ).toHaveLength(0);
    expect(hrefs(links)).toContain('/app');
    expect(hrefs(links)).not.toContain('/manager');
    expect(hrefs(links)).not.toContain('/auditor');
  });

  it('MANAGER no suma extras (solo accede a su panel)', () => {
    const managerRoutes = { base: '/manager', profile: '/manager/profile' };
    expect(
      hrefs(buildSidebarLinks(managerRoutes, clientOf('MANAGER'))),
    ).toEqual(['/manager', '/manager/profile']);
  });

  it('sin profile ni stats solo deja Inicio', () => {
    expect(hrefs(buildSidebarLinks({ base: '/auditor' }, null))).toEqual([
      '/auditor',
    ]);
  });
});

describe('orderSidebarLinks', () => {
  const base = buildSidebarLinks(ROOT_ROUTES, clientOf('ROOT'));

  it('aplica el orden persistido y descarta hrefs desconocidos', () => {
    const ordered = orderSidebarLinks(base, ['/root/stats', '/nope', '/root']);
    expect(hrefs(ordered)[0]).toBe('/root/stats');
    expect(hrefs(ordered)).not.toContain('/nope');
    expect(hrefs(ordered)).toHaveLength(base.length);
  });

  it('conserva al final los enlaces nuevos no guardados', () => {
    const extended: NavigationLink[] = [
      ...base,
      {
        label: 'Nuevo',
        href: '/root/nuevo',
        icon: null,
        type: 'navigation',
      } as unknown as NavigationLink,
    ];
    const ordered = orderSidebarLinks(extended, ['/root/stats']);
    expect(hrefs(ordered)[0]).toBe('/root/stats');
    expect(hrefs(ordered)).toContain('/root/nuevo');
  });

  it.each([null, []] as Array<string[] | null>)(
    'devuelve la base con orden %p',
    order => {
      expect(orderSidebarLinks(base, order)).toBe(base);
    },
  );
});

describe('groupSidebarLinks', () => {
  const base = buildSidebarLinks(ROOT_ROUTES, clientOf('ROOT'));

  it('ROOT ordena plataforma antes que producto', () => {
    const ids = groupSidebarLinks(base, 'ROOT').map(group => group.id);
    expect(ids).toEqual(['cuenta', 'plataforma', 'estudio', 'producto']);
  });

  it('otros roles mantienen cuenta > estudio > producto > plataforma', () => {
    const mixedBase = buildSidebarLinks(ROOT_ROUTES, clientOf('ADMIN'));
    expect(groupSidebarLinks(mixedBase, 'ADMIN').map(g => g.id)).toEqual([
      'cuenta',
      'estudio',
      'producto',
      'plataforma',
    ]);
  });

  it('ROOT agrupa los saltos entre paneles en plataforma', () => {
    const groups = groupSidebarLinks(
      buildSidebarLinks(ROOT_ROUTES, clientOf('ROOT')),
      'ROOT',
    );
    const platform = groups.find(group => group.id === 'plataforma');
    expect(hrefs(platform?.links ?? [])).toEqual(
      expect.arrayContaining(['/root/stats', '/manager', '/app', '/auditor']),
    );
  });

  it('filtra los grupos sin enlaces', () => {
    const adminBase = buildSidebarLinks(ADMIN_ROUTES, clientOf('ADMIN'));
    expect(groupSidebarLinks(adminBase, 'ADMIN').map(g => g.id)).toEqual([
      'cuenta',
      'estudio',
      'producto',
    ]);
  });

  it('agrupa las nueve herramientas del estudio bajo Estudio en orden de producción', () => {
    const studio = groupSidebarLinks(buildSidebarLinks(ADMIN_ROUTES, null), null).find(
      group => group.id === 'estudio',
    );
    expect(studio?.label).toBe('Estudio');
    expect(studio?.links.map(link => link.label)).toEqual([
      'Kit de marca',
      'Investigación',
      'Guion',
      'Voz y música',
      'Escenas',
      'Avatares',
      'Presentadores',
      'Estilos de subtítulos',
      'Videos',
    ]);
  });

  it('numera los pasos del estudio y marca los opcionales', () => {
    const studio = groupSidebarLinks(buildSidebarLinks(ADMIN_ROUTES, null), null).find(
      group => group.id === 'estudio',
    );
    const descriptions = studio?.links.map(link => link.description) ?? [];
    expect(descriptions[0]).toMatch(/^Paso 1\. .*\(opcional\)$/);
    expect(descriptions[2]).toMatch(/^Paso 3\. /);
    expect(descriptions[2]).not.toMatch(/opcional/);
    expect(descriptions[8]).toMatch(/^Paso 9\. /);
  });

  it('filtra grupos vacíos y cae a producto sin grupo', () => {
    const link = {
      label: 'X',
      href: '/x',
      icon: null,
      type: 'navigation',
    } as unknown as NavigationLink;
    const groups = groupSidebarLinks([link], null);
    expect(groups).toHaveLength(1);
    expect(groups[0].id).toBe('producto');
  });
});
