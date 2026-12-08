import React from 'react';

/**
 * Tipos y constantes de la sidebar (port de uxideoar, adaptado).
 * Sin dependencias: solo tipos, constantes y funciones puras.
 */

/** Posiciones posibles de la barra lateral. */
export type SidebarPosition = 'left' | 'right' | 'top' | 'bottom';

export const SIDEBAR_POSITIONS: SidebarPosition[] = [
  'left',
  'right',
  'top',
  'bottom',
];

export const SIDEBAR_MOBILE_POSITIONS: SidebarPosition[] = [
  'left',
  'right',
  'bottom',
];

export const SIDEBAR_POSITION_KEY = 'uxideoar:sidebar-position';
export const SIDEBAR_LINK_ORDER_KEY = 'uxideoar:sidebar-link-order';
export const SIDEBAR_HIDDEN_KEY = 'uxideoar:sidebar-hidden';
export const SIDEBAR_GROUPS_KEY = 'uxideoar:sidebar-groups';

export const SIDEBAR_POSITION_LABEL: Record<SidebarPosition, string> = {
  left: 'izquierda',
  right: 'derecha',
  top: 'arriba',
  bottom: 'abajo',
};

/** Rotación de la flecha para que apunte a dónde está la barra. */
export const SIDEBAR_POSITION_ROTATION: Record<SidebarPosition, number> = {
  left: 180,
  right: 0,
  top: -90,
  bottom: 90,
};

/** Agrupación semántica de la navegación del template. */
export type SidebarGroupId = 'cuenta' | 'estudio' | 'producto' | 'plataforma';

export const SIDEBAR_GROUP_LABEL: Record<SidebarGroupId, string> = {
  cuenta: 'Cuenta',
  estudio: 'Estudio',
  producto: 'Producto',
  plataforma: 'Plataforma',
};

export function isSidebarPosition(value: unknown): value is SidebarPosition {
  return (
    typeof value === 'string' &&
    (SIDEBAR_POSITIONS as string[]).includes(value)
  );
}

/** Orden persistido: hrefs internos únicos, tope 100. `null` si inválido. */
export function normalizeSidebarOrder(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
    return null;
  }
  return [...new Set(value)].filter(href => href.startsWith('/')).slice(0, 100);
}

/** Tipos de enlace del menú. */
export type LinkType = 'navigation' | 'whatsapp' | 'external' | 'action';

export interface BaseLink {
  label: string;
  icon: React.ReactElement;
  type: LinkType;
  order?: number;
  category?: string;
  description?: string;
  group?: SidebarGroupId;
}

export interface NavigationLink extends BaseLink {
  type: 'navigation';
  href: string;
  /** Si es `false`, no se aplica el estilo activo aunque el pathname coincida. */
  highlightActive?: boolean;
}

export interface WhatsAppLink extends BaseLink {
  type: 'whatsapp';
  href?: never;
  phoneNumber?: string;
  message?: string;
}

export interface ExternalLink extends BaseLink {
  type: 'external';
  href: string;
}

export interface ActionLink extends BaseLink {
  type: 'action';
  onClick: () => void | Promise<void>;
  href?: never;
}

export type SidebarLink =
  | NavigationLink
  | WhatsAppLink
  | ExternalLink
  | ActionLink;

export interface SidebarLinkGroup {
  id: string;
  label: string;
  links: NavigationLink[];
}

/**
 * Enlace activo: coincidencia exacta o prefijo. Las raíces de panel (`/root`,
 * `/admin`…) solo activan en exacto (port de uxideoar: `PANEL_HOME`):
 * si no, «Inicio» quedaría activo en `/admin/profile`. Solo navegación
 * participa (`highlightActive: false` lo excluye, p. ej. Perfil).
 */
export function isSidebarNavActive(
  pathname: string,
  href: string,
  highlightActive?: boolean,
): boolean {
  if (highlightActive === false) return false;
  if (pathname === href) return true;
  if (/^\/[^/]+$/.test(href)) return false;
  return pathname.startsWith(`${href}/`);
}
