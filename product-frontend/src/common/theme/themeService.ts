import { httpClient } from '@/common/api/HttpClient';
import { sanitizeOverrides, ThemeOverrides } from './primitives';

interface ThemeResponse {
  overrides: Record<string, string>;
}

/**
 * Cliente del módulo de tema por usuario (backend: /theme/me).
 *
 * La LECTURA del tema ya no ocurre aquí: la hace el servidor en
 * `theme.server.ts` durante el render, para evitar el FOUC y para no pegarle a
 * /theme/me en cada visita anónima a una ruta pública.
 *
 * save/reset solo se llaman desde el editor de colores (usuario autenticado y
 * con acción explícita), así que sí usan el HttpClient normal.
 */
export const themeService = {
  async saveMine(overrides: ThemeOverrides): Promise<ThemeOverrides> {
    const res = await httpClient.put<ThemeResponse>('/theme/me', { overrides });
    return sanitizeOverrides(res?.overrides);
  },

  async resetMine(): Promise<ThemeOverrides> {
    const res = await httpClient.delete<ThemeResponse>('/theme/me');
    return sanitizeOverrides(res?.overrides);
  },
};
