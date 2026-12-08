import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOBILE_MAX_WIDTH } from '@/common/config/breakpoints';
import { getMySidebar, saveMySidebar } from '../api/sidebar.api';
import {
  SIDEBAR_HIDDEN_KEY,
  SIDEBAR_LINK_ORDER_KEY,
  SIDEBAR_MOBILE_POSITIONS,
  SIDEBAR_POSITION_KEY,
  SIDEBAR_POSITIONS,
  isSidebarPosition,
  normalizeSidebarOrder,
  type SidebarPosition,
} from './SidebarAdmin.types';

export interface SidebarPositionState {
  position: SidebarPosition;
  hidden: boolean;
  isMobileView: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  cyclePosition: () => void;
  hideSidebar: () => void;
  showSidebar: () => void;
  /** Orden remoto/local para hidratar el hook de orden. */
  initialLinkOrder: string[] | null;
  /**
   * Marca un cambio explícito local (p. ej. reordenar): el efecto remoto deja
   * de pisarlo al llegar tarde (paridad con el monolito de uxideoar).
   */
  markExplicitChange: () => void;
}

/**
 * Posición, visibilidad y viewport de la sidebar (port de uxideoar).
 *
 * Fuente de verdad entre dispositivos: `GET /theme/me/sidebar`. Mientras
 * llega, manda localStorage (sin salto visible) y queda como respaldo si la
 * API falla. `useLayoutEffect` en la restauración para no pisar lo guardado.
 * El orden remoto sale por `initialLinkOrder` (vía única): quien lo consume
 * lo aplica una sola vez y así no hay doble hidratación.
 */
export function useSidebarPosition(): SidebarPositionState {
  const [position, setPosition] = useState<SidebarPosition>('left');
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [initialLinkOrder, setInitialLinkOrder] = useState<string[] | null>(
    null,
  );
  const persistedPosition = useRef<SidebarPosition>('left');
  const persistedLinkOrder = useRef<string[] | null>(null);
  const persistedHidden = useRef(false);
  const persistedCollapsedGroups = useRef<string[]>([]);
  const hasExplicitSidebarChange = useRef(false);
  const hasInitializedViewport = useRef(false);
  const previousIsMobile = useRef<boolean | null>(null);

  // Restaurar posición (antes de pintar para no pisarla al persistir).
  useLayoutEffect(() => {
    try {
      const raw = window.localStorage.getItem(SIDEBAR_POSITION_KEY);
      if (isSidebarPosition(raw)) {
        persistedPosition.current = raw;
        setPosition(
          window.innerWidth <= MOBILE_MAX_WIDTH && raw === 'top' ? 'left' : raw,
        );
      }
    } catch {
      /* localStorage inaccesible */
    }
  }, []);

  // Restaurar ocultado total.
  useLayoutEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_HIDDEN_KEY) === 'true') {
        persistedHidden.current = true;
        setHidden(true);
      }
    } catch {
      /* localStorage inaccesible */
    }
  }, []);

  // Restaurar orden local (el remoto puede completarlo después).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SIDEBAR_LINK_ORDER_KEY);
      if (!raw) return;
      const restoredOrder = normalizeSidebarOrder(JSON.parse(raw) as unknown);
      if (restoredOrder) {
        persistedLinkOrder.current = restoredOrder;
        setInitialLinkOrder(restoredOrder);
      }
    } catch {
      /* json corrupto / localStorage inaccesible */
    }
  }, []);

  // Atributos públicos para CSS y persistencia local de posición/oculto.
  // `useLayoutEffect`: van antes del primer pintado para que la sidebar no
  // parpadee en la posición por defecto (izquierda) al recargar con otra
  // guardada (p. ej. franja arriba/abajo).
  useLayoutEffect(() => {
    document.body.setAttribute('data-sidebar-position', position);
    try {
      window.localStorage.setItem(
        SIDEBAR_POSITION_KEY,
        persistedPosition.current,
      );
    } catch {
      /* ignore */
    }
    return () => document.body.removeAttribute('data-sidebar-position');
  }, [position]);

  // Estado abierto para que layout-shell reserve el contenido en escritorio.
  useLayoutEffect(() => {
    document.body.setAttribute('data-sidebar-open', open ? 'true' : 'false');
    return () => document.body.removeAttribute('data-sidebar-open');
  }, [open]);

  useLayoutEffect(() => {
    document.body.setAttribute('data-sidebar-hidden', hidden ? 'true' : 'false');
    try {
      window.localStorage.setItem(SIDEBAR_HIDDEN_KEY, hidden ? 'true' : 'false');
    } catch {
      /* ignore */
    }
    return () => document.body.removeAttribute('data-sidebar-hidden');
  }, [hidden]);

  const persistRemote = useCallback(
    (nextPosition: SidebarPosition, nextLinkOrder: string[]) => {
      void saveMySidebar({
        position: nextPosition,
        linkOrder: nextLinkOrder,
        hidden: persistedHidden.current,
        collapsedGroups: persistedCollapsedGroups.current,
      }).catch(() => {
        // La copia local permanece disponible si la sincronización falla.
      });
    },
    [],
  );

  // Remoto como fuente de verdad (sin pisar cambios explícitos locales).
  useEffect(() => {
    let active = true;
    void getMySidebar().then(preferences => {
      if (!active || !preferences || hasExplicitSidebarChange.current) return;
      if (preferences.position) {
        persistedPosition.current = preferences.position;
        setPosition(
          window.innerWidth <= MOBILE_MAX_WIDTH &&
            preferences.position === 'top'
            ? 'left'
            : preferences.position,
        );
      }
      persistedHidden.current = preferences.hidden;
      setHidden(preferences.hidden);
      persistedCollapsedGroups.current = preferences.collapsedGroups;
      if (preferences.linkOrder.length > 0) {
        persistedLinkOrder.current = preferences.linkOrder;
        setInitialLinkOrder(preferences.linkOrder);
        try {
          window.localStorage.setItem(
            SIDEBAR_LINK_ORDER_KEY,
            JSON.stringify(preferences.linkOrder),
          );
        } catch {
          /* localStorage inaccesible */
        }
      }
      // Migra preferencia local previa si el servidor aún no tiene nada.
      const localOrder = persistedLinkOrder.current ?? [];
      if (
        persistedPosition.current !== 'left' ||
        localOrder.length > 0 ||
        persistedHidden.current
      ) {
        persistRemote(persistedPosition.current, localOrder);
      }
    });
    return () => {
      active = false;
    };
  }, [persistRemote]);

  const cyclePosition = useCallback(() => {
    // Implementación fuera del updater para leer el viewport actual.
    const mobile = window.innerWidth <= MOBILE_MAX_WIDTH;
    const avail = mobile ? SIDEBAR_MOBILE_POSITIONS : SIDEBAR_POSITIONS;
    setPosition(p => {
      const current = avail.includes(p) ? p : 'left';
      const next = avail[(avail.indexOf(current) + 1) % avail.length];
      persistedPosition.current = next;
      hasExplicitSidebarChange.current = true;
      persistRemote(next, persistedLinkOrder.current ?? []);
      return next;
    });
  }, [persistRemote]);

  const markExplicitChange = useCallback(() => {
    hasExplicitSidebarChange.current = true;
  }, []);

  const hideSidebar = useCallback(() => {
    persistedHidden.current = true;
    hasExplicitSidebarChange.current = true;
    setHidden(true);
    persistRemote(
      persistedPosition.current,
      persistedLinkOrder.current ?? [],
    );
  }, [persistRemote]);
  const showSidebar = useCallback(() => {
    persistedHidden.current = false;
    hasExplicitSidebarChange.current = true;
    setHidden(false);
    persistRemote(
      persistedPosition.current,
      persistedLinkOrder.current ?? [],
    );
  }, [persistRemote]);

  // Viewport: móvil = drawer overlay; escritorio = riel persistente.
  const isMobileViewRef = useRef(false);
  useEffect(() => {
    const syncViewportSidebar = () => {
      const mobile = window.innerWidth <= MOBILE_MAX_WIDTH;
      isMobileViewRef.current = mobile;
      setIsMobileView(mobile);
      if (mobile) {
        setPosition(current => (current === 'top' ? 'left' : current));
      } else {
        setPosition(persistedPosition.current);
      }
      if (!hasInitializedViewport.current) {
        setOpen(!mobile);
        hasInitializedViewport.current = true;
        previousIsMobile.current = mobile;
        return;
      }
      if (previousIsMobile.current !== mobile) {
        setOpen(!mobile);
        previousIsMobile.current = mobile;
      }
    };
    syncViewportSidebar();
    window.addEventListener('resize', syncViewportSidebar);
    return () => window.removeEventListener('resize', syncViewportSidebar);
  }, []);

  return {
    position,
    hidden,
    isMobileView,
    open,
    setOpen,
    cyclePosition,
    hideSidebar,
    showSidebar,
    initialLinkOrder,
    markExplicitChange,
  };
}
