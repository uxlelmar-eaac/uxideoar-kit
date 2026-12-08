'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { PRIMITIVE_KEYS, type ThemeOverrides } from './primitives';
import { themeService } from './themeService';

interface ThemeContextValue {
  /** Overrides que se están pintando ahora mismo (guardados o preview). */
  applied: ThemeOverrides;
  /** Último set guardado en el perfil del usuario. */
  saved: ThemeOverrides;
  /** Se conserva por compatibilidad; siempre false: el tema llega resuelto del servidor. */
  loading: boolean;
  /** Aplica un preview en vivo (no persiste). */
  preview: (overrides: ThemeOverrides) => void;
  /** Descarta el preview y vuelve a lo guardado. */
  clearPreview: () => void;
  /** Persiste overrides en el perfil del usuario. */
  save: (overrides: ThemeOverrides) => Promise<void>;
  /** Restaura los colores por defecto del sistema. */
  reset: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Construye el contenido del <style>: solo declara los primitivos sobrescritos. */
export function buildRootCss(overrides: ThemeOverrides): string {
  const decls = PRIMITIVE_KEYS.filter((k) => overrides[k])
    .map((k) => `${k}:${overrides[k]};`)
    .join('');
  return decls ? `:root{${decls}}` : '';
}

interface ThemeProviderProps {
  children: ReactNode;
  /**
   * Overrides resueltos EN EL SERVIDOR (ver theme.server.ts).
   * Al llegar ya en el HTML inicial no hay parpadeo de paleta (FOUC) ni una
   * petición a /theme/me por cada carga de página.
   */
  initial?: ThemeOverrides;
}

/**
 * Provee y aplica el tema de color del usuario a TODA la app.
 * Inyecta un único <style> con overrides sobre :root (sin estilos inline por
 * componente). Como se renderiza después de globals.css en el orden del
 * documento, gana en la cascada.
 */
export function ThemeProvider({ children, initial }: ThemeProviderProps) {
  const [saved, setSaved] = useState<ThemeOverrides>(initial ?? {});
  const [previewState, setPreviewState] = useState<ThemeOverrides | null>(null);

  const applied = previewState ?? saved;

  const preview = useCallback(
    (overrides: ThemeOverrides) => setPreviewState(overrides),
    [],
  );
  const clearPreview = useCallback(() => setPreviewState(null), []);

  const save = useCallback(async (overrides: ThemeOverrides) => {
    const persisted = await themeService.saveMine(overrides);
    setSaved(persisted);
    setPreviewState(null);
  }, []);

  const reset = useCallback(async () => {
    const persisted = await themeService.resetMine();
    setSaved(persisted);
    setPreviewState(null);
  }, []);

  const css = useMemo(() => buildRootCss(applied), [applied]);

  const value = useMemo<ThemeContextValue>(
    () => ({ applied, saved, loading: false, preview, clearPreview, save, reset }),
    [applied, saved, preview, clearPreview, save, reset],
  );

  return (
    <ThemeContext.Provider value={value}>
      {/* Un único <style> global; ya viene relleno desde el servidor. */}
      <style
        id="user-theme-overrides"
        dangerouslySetInnerHTML={{ __html: css }}
      />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de <ThemeProvider>');
  }
  return ctx;
}
