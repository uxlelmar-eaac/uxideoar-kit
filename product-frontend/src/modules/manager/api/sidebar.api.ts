import { httpClient } from '@/common/api/HttpClient';

/** Posición persistida de la barra lateral. */
export type SidebarPositionDto = 'left' | 'right' | 'top' | 'bottom';

/** Preferencias de sidebar tal como las devuelve `GET /theme/me/sidebar`. */
export interface SidebarPrefsDto {
  position: SidebarPositionDto;
  linkOrder: string[];
  hidden: boolean;
  collapsedGroups: string[];
}

function isSidebarPositionDto(value: unknown): value is SidebarPositionDto {
  return (
    value === 'left' ||
    value === 'right' ||
    value === 'top' ||
    value === 'bottom'
  );
}

/** `GET /theme/me/sidebar` (si falla, el llamante usa localStorage). */
export async function getMySidebar(): Promise<SidebarPrefsDto | null> {
  try {
    const raw = await httpClient.get<Partial<SidebarPrefsDto>>(
      '/theme/me/sidebar',
    );
    if (!raw || typeof raw !== 'object') return null;
    return {
      position: isSidebarPositionDto(raw.position) ? raw.position : 'left',
      linkOrder: Array.isArray(raw.linkOrder)
        ? raw.linkOrder.filter(
            (h): h is string => typeof h === 'string' && h.startsWith('/'),
          )
        : [],
      hidden: raw.hidden === true,
      collapsedGroups: Array.isArray(raw.collapsedGroups)
        ? raw.collapsedGroups.filter((g): g is string => typeof g === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

/** `PUT /theme/me/sidebar` (el llamante conserva la copia local si falla). */
export async function saveMySidebar(
  prefs: SidebarPrefsDto,
): Promise<SidebarPrefsDto | null> {
  try {
    return await httpClient.put<SidebarPrefsDto>('/theme/me/sidebar', prefs);
  } catch {
    return null;
  }
}
