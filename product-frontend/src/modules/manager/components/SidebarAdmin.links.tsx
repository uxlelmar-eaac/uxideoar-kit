'use client';

import Link from 'next/link';
import React from 'react';
import {
  HiChartBar,
  HiChartPie,
  HiCpuChip,
  HiPhoto,
  HiServerStack,
  HiShieldCheck,
  HiSquares2X2,
  HiTrash,
  HiUserCircle,
  HiWrenchScrewdriver,
} from 'react-icons/hi2';
import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import { getPanelsForRole } from '@/common/core/access/panelPermissions';
import type { Client } from '@/modules/auth/types/client.types';
import navStyles from '../styles/SidebarClient.nav.module.css';
import { buildStudioSectionLinks } from './SidebarAdmin.studioLinks';
import {
  isSidebarNavActive,
  SIDEBAR_GROUP_LABEL,
  type NavigationLink,
  type SidebarGroupId,
  type SidebarLink,
  type SidebarLinkGroup,
} from './SidebarAdmin.types';

export interface AppRoutes {
  base: string;
  profile?: string;
  stats?: string;
}

export interface RevealTooltip {
  (
    event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    link: SidebarLink,
  ): void;
}

/**
 * Enlaces base del shell: Inicio + Perfil + Estadísticas + saltos entre
 * paneles permitidos al rol (antes vivían en el drawer flotante
 * `ViewDashboards`, eliminado por duplicar la navegación).
 * `profile`/`stats` son opcionales: el panel ROOT aporta `stats`. El panel
 * actual nunca se duplica (se filtra por `base`); en la práctica solo ROOT ve
 * extras, porque es el único rol con acceso a varios paneles.
 */
export function buildSidebarLinks(
  appRoutes: AppRoutes,
  client: Client | null,
): NavigationLink[] {
  const links: NavigationLink[] = [
    {
      label: 'Inicio',
      href: appRoutes.base,
      icon: <HiChartBar size={20} />,
      type: 'navigation',
      order: 0,
      category: 'principal',
      description: 'Resumen del panel',
      group: 'producto',
    },
  ];
  if (appRoutes.profile) {
    links.push({
      label: 'Perfil',
      href: appRoutes.profile,
      icon: <HiUserCircle size={20} />,
      type: 'navigation',
      order: 1,
      category: 'principal',
      description: 'Cuenta y seguridad',
      group: 'cuenta',
      highlightActive: false,
    });
  }
  if (appRoutes.stats) {
    links.push({
      label: 'Estadísticas',
      href: appRoutes.stats,
      icon: <HiChartPie size={20} />,
      type: 'navigation',
      order: 2,
      category: 'principal',
      description: 'Métricas de la plataforma',
      group: 'plataforma',
    });
  }
  // The client panel is where videos get made; finished renders live in the Videos workshop.
  if (appRoutes.base === '/app') {
    links.push(...buildStudioSectionLinks());
    links.push({
      label: 'Biblioteca',
      href: '/app/assets',
      icon: <HiPhoto size={20} />,
      type: 'navigation',
      order: 3,
      category: 'principal',
      description: 'Tus imágenes de fondo',
      group: 'producto',
    });
    links.push({
      label: 'Conexiones de IA',
      href: '/app/ai',
      icon: <HiCpuChip size={20} />,
      type: 'navigation',
      order: 3,
      category: 'principal',
      description: 'Conecta tus proveedores de IA',
      group: 'producto',
    });
    if (isKitLocalMode()) {
      links.push({
        label: 'Motor local',
        href: '/app/motor-local',
        icon: <HiServerStack size={20} />,
        type: 'navigation',
        order: 4,
        category: 'principal',
        description:
          'Stack Docker, nube, diagnóstico, perfiles, registros y respaldos',
        group: 'plataforma',
      });
    }
  }
  const role = typeof client?.role === 'string' ? client.role.trim().toUpperCase() : '';
  const isRootPanel = appRoutes.base === '/root';
  // Root reparte los módulos; el resto de paneles no tiene esta pantalla.
  if (isRootPanel && role === 'ROOT') {
    links.push({
      label: 'Permisos',
      href: '/root/access',
      icon: <HiShieldCheck size={20} />,
      type: 'navigation',
      order: 3,
      category: 'principal',
      description: 'Qué módulos puede usar cada usuario',
      group: 'plataforma',
    });
    links.push({
      label: 'Preparación',
      href: '/root/preparacion',
      icon: <HiWrenchScrewdriver size={20} />,
      type: 'navigation',
      order: 4,
      category: 'principal',
      description: 'Qué instalar en el servidor',
      group: 'plataforma',
    });
  }
  // Estudio: pantallas del producto que root ya tiene, con entrada propia; los renders viven en Videos.
  if (isRootPanel) {
    links.push(...buildStudioSectionLinks());
  }
  // Oversight de IA: solo root ve lo que cada quien conectó.
  if (isRootPanel && role === 'ROOT') {
    links.push({
      label: 'Conexiones de IA',
      href: '/root/ai',
      icon: <HiCpuChip size={20} />,
      type: 'navigation',
      order: 6,
      category: 'principal',
      description: 'Quién conectó qué proveedor',
      group: 'plataforma',
    });
  }
  // Papelera: preselecciona "incluir eliminados" en el listado (`?vista=papelera`).
  // Sin `highlightActive` no compite con Inicio: `pathname` nunca trae query.
  if (isRootPanel) {
    links.push({
      label: 'Papelera',
      href: '/root?vista=papelera',
      icon: <HiTrash size={20} />,
      type: 'navigation',
      order: 3,
      category: 'principal',
      description: 'Usuarios eliminados',
      group: 'producto',
      highlightActive: false,
    });
  }
  getPanelsForRole(role)
    .filter(panel => panel.path !== appRoutes.base)
    .forEach((panel, index) => {
      const isRootPanel = panel.id === 'root';
      links.push({
        label: isRootPanel ? 'Panel ROOT' : panel.name,
        href: panel.path,
        icon: isRootPanel ? <HiShieldCheck size={20} /> : <HiSquares2X2 size={20} />,
        type: 'navigation',
        order: 10 + index,
        category: 'principal',
        description: panel.description,
        group: 'plataforma',
      });
    });
  return links;
}

/** Aplica el orden persistido (hrefs) sobre los links base. */
export function orderSidebarLinks(
  base: NavigationLink[],
  linkOrder: string[] | null,
): NavigationLink[] {
  if (!linkOrder || linkOrder.length === 0) return base;
  const byHref = new Map<string, NavigationLink>(base.map(l => [l.href, l]));
  const result: NavigationLink[] = [];
  for (const href of linkOrder) {
    const found = byHref.get(href);
    if (found) {
      result.push(found);
      byHref.delete(href);
    }
  }
  result.push(...byHref.values());
  return result;
}

/** Agrupa por `cuenta/producto/plataforma` (ROOT: plataforma antes). */
export function groupSidebarLinks(
  links: NavigationLink[],
  role: string | null,
): SidebarLinkGroup[] {
  const order: SidebarGroupId[] =
    (role || '').trim().toUpperCase() === 'ROOT'
      ? ['cuenta', 'plataforma', 'estudio', 'producto']
      : ['cuenta', 'estudio', 'producto', 'plataforma'];
  return order
    .map(id => ({
      id,
      label: SIDEBAR_GROUP_LABEL[id],
      links: links.filter(l => (l.group ?? 'producto') === id),
    }))
    .filter(g => g.links.length > 0);
}

export interface RenderLinkDeps {
  pathname: string;
  showTooltip: boolean;
  revealTooltip: RevealTooltip;
  hideTooltip: () => void;
  onNavigate: () => void;
  onWhatsApp: (phoneNumber?: string, message?: string) => void;
  onExternal: (href: string) => void;
  onAction: (run: () => void | Promise<void>) => void;
}

/** Render de un enlace individual (navigation/whatsapp/external/action). */
export function renderSidebarLink(link: SidebarLink, deps: RenderLinkDeps) {
  const {
    pathname,
    showTooltip,
    revealTooltip,
    hideTooltip,
    onNavigate,
    onWhatsApp,
    onExternal,
    onAction,
  } = deps;
  const isActive =
    link.type === 'navigation' &&
    isSidebarNavActive(pathname, link.href, link.highlightActive);

  if (link.type === 'navigation') {
    return (
      <li key={`nav-${link.href}::${link.label}`} className={navStyles.linkItem}>
        <Link
          href={link.href}
          className={`${navStyles.linkButton}${isActive ? ` ${navStyles.active}` : ''}`}
          onClick={onNavigate}
          onMouseEnter={e => revealTooltip(e, link)}
          onMouseLeave={hideTooltip}
          onFocus={e => revealTooltip(e, link)}
          onBlur={hideTooltip}
          aria-current={isActive ? 'page' : undefined}
          aria-label={
            link.description ? `${link.label}. ${link.description}` : link.label
          }
          title={showTooltip ? undefined : (link.description ?? link.label)}
        >
          <span className={navStyles.linkIcon}>{link.icon}</span>
          <span className={navStyles.linkContent}>
            <span>{link.label}</span>
            {link.description ? (
              <small className={navStyles.linkDescription}>{link.description}</small>
            ) : null}
          </span>
        </Link>
      </li>
    );
  }

  if (link.type === 'whatsapp') {
    return (
      <li key={`whatsapp-${link.label}`} className={navStyles.linkItem}>
        <button
          type="button"
          className={navStyles.linkButton}
          onClick={() => onWhatsApp(link.phoneNumber, link.message)}
          onMouseEnter={e => revealTooltip(e, link)}
          onMouseLeave={hideTooltip}
          onFocus={e => revealTooltip(e, link)}
          onBlur={hideTooltip}
          aria-label={`${link.label} - Abrir WhatsApp`}
        >
          <span className={navStyles.linkIcon}>{link.icon}</span>
          <span>{link.label}</span>
        </button>
      </li>
    );
  }

  if (link.type === 'external') {
    return (
      <li key={`ext-${link.href}::${link.label}`} className={navStyles.linkItem}>
        <button
          type="button"
          className={navStyles.linkButton}
          onClick={() => onExternal(link.href)}
          onMouseEnter={e => revealTooltip(e, link)}
          onMouseLeave={hideTooltip}
          onFocus={e => revealTooltip(e, link)}
          onBlur={hideTooltip}
          aria-label={`${link.label} - Abrir en nueva pestaña`}
        >
          <span className={navStyles.linkIcon}>{link.icon}</span>
          <span>{link.label}</span>
        </button>
      </li>
    );
  }

  return (
    <li key={`action-${link.label}`} className={navStyles.linkItem}>
      <button
        type="button"
        className={navStyles.linkButton}
        onClick={() => onAction(link.onClick)}
        onMouseEnter={e => revealTooltip(e, link)}
        onMouseLeave={hideTooltip}
        onFocus={e => revealTooltip(e, link)}
        onBlur={hideTooltip}
        aria-label={link.label}
      >
        <span className={navStyles.linkIcon}>{link.icon}</span>
        <span>{link.label}</span>
      </button>
    </li>
  );
}
