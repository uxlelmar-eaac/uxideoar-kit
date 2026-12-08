/**
 * Saneado de preferencias de la barra lateral.
 *
 * Misma filosofía que el saneado de colores (`theme.service.ts`): nunca se
 * confía en el cliente — todo lo no reconocido se descarta en lugar de
 * persistirse.
 */

/** Posiciones admitidas para la barra lateral. */
export const SIDEBAR_POSITIONS = ['left', 'right', 'top', 'bottom'] as const;

export type SidebarPosition = (typeof SIDEBAR_POSITIONS)[number];

export interface SidebarPreferences {
  position: SidebarPosition;
  linkOrder: string[];
  hidden: boolean;
  collapsedGroups: string[];
}

const MAX_LINK_ORDER = 100;
const MAX_COLLAPSED_GROUPS = 20;

/** Hrefs válidos: rutas internas (`/...`), sin duplicados, tope de 100. */
function sanitizeLinkOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const href = item.trim();
    if (!href.startsWith('/') || out.includes(href)) continue;
    out.push(href);
    if (out.length >= MAX_LINK_ORDER) break;
  }
  return out;
}

/** Ids de grupo colapsados: strings cortos, únicos, tope de 20. */
function sanitizeCollapsedGroups(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const id = item.trim().slice(0, 64);
    if (!id || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_COLLAPSED_GROUPS) break;
  }
  return out;
}

/** Valores por defecto cuando el usuario aún no guardó nada. */
export function defaultSidebarPreferences(): SidebarPreferences {
  return {
    position: 'left',
    linkOrder: [],
    hidden: false,
    collapsedGroups: [],
  };
}

/** Entrada parcial del cliente → preferencias completas y saneadas. */
export function sanitizeSidebarPreferences(
  raw: Record<string, unknown> | null | undefined,
): SidebarPreferences {
  if (!raw || typeof raw !== 'object') return defaultSidebarPreferences();
  const position = (SIDEBAR_POSITIONS as readonly string[]).includes(
    raw.position as string,
  )
    ? (raw.position as SidebarPosition)
    : 'left';
  return {
    position,
    linkOrder: sanitizeLinkOrder(raw.linkOrder),
    hidden: raw.hidden === true,
    collapsedGroups: sanitizeCollapsedGroups(raw.collapsedGroups),
  };
}
