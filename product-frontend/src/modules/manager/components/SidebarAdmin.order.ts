import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveMySidebar } from '../api/sidebar.api';
import {
  SIDEBAR_GROUPS_KEY,
  SIDEBAR_HIDDEN_KEY,
  SIDEBAR_LINK_ORDER_KEY,
  type NavigationLink,
  type SidebarLinkGroup,
  type SidebarPosition,
} from './SidebarAdmin.types';

export interface SidebarOrderApi {
  linkOrder: string[] | null;
  applyRemoteOrder: (order: string[]) => void;
  handleReorderGroup: (
    groups: SidebarLinkGroup[],
    orderedLinks: NavigationLink[],
    groupId: string,
    from: number,
    to: number,
    position: SidebarPosition,
  ) => void;
  collapsedGroups: Record<string, boolean>;
  toggleGroup: (id: string) => void;
}

/**
 * Orden del menú y grupos colapsados (port de uxideoar).
 * Persiste en localStorage y espeja al servidor (falla en silencio).
 * `onExplicitChange` avisa al hook de posición para que el remoto tardío no
 * pise un reorden del usuario.
 */
export function useSidebarOrder(options?: {
  onExplicitChange?: () => void;
}): SidebarOrderApi {
  const { onExplicitChange } = options ?? {};
  const [linkOrder, setLinkOrder] = useState<string[] | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});
  const persistedLinkOrder = useRef<string[] | null>(null);
  const persistedPosition = useRef<SidebarPosition>('left');
  const collapsedGroupsRef = useRef<Record<string, boolean>>({});
  const hasHydratedGroups = useRef(false);
  const skippedFirstGroupsPersist = useRef(false);

  // Hidratar grupos colapsados antes de pintar (evita parpadeo).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SIDEBAR_GROUPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object') {
          const entries = Object.entries(
            parsed as Record<string, unknown>,
          ).filter(
            (entry): entry is [string, boolean] =>
              typeof entry[1] === 'boolean',
          );
          const restored = Object.fromEntries(entries);
          collapsedGroupsRef.current = restored;
          setCollapsedGroups(restored);
        }
      }
    } catch {
      /* json corrupto / localStorage inaccesible */
    } finally {
      hasHydratedGroups.current = true;
    }
  }, []);

  // Persistir colapsados (la primera pasada solo confirma hidratación).
  useEffect(() => {
    if (!hasHydratedGroups.current) return;
    if (!skippedFirstGroupsPersist.current) {
      skippedFirstGroupsPersist.current = true;
      return;
    }
    try {
      window.localStorage.setItem(
        SIDEBAR_GROUPS_KEY,
        JSON.stringify(collapsedGroups),
      );
    } catch {
      /* ignore */
    }
  }, [collapsedGroups]);

  const persistOrder = useCallback((order: string[]) => {
    persistedLinkOrder.current = order;
    setLinkOrder(order);
    try {
      window.localStorage.setItem(SIDEBAR_LINK_ORDER_KEY, JSON.stringify(order));
    } catch {
      /* ignore */
    }
    // Reenvía el resto de preferencias tal cual están (local + ref): antes se
    // escribía `hidden: false` y `collapsedGroups: []` y se borraba en el
    // servidor lo que el usuario ya tenía guardado.
    let hidden = false;
    try {
      hidden = window.localStorage.getItem(SIDEBAR_HIDDEN_KEY) === 'true';
    } catch {
      /* ignore */
    }
    const collapsed = Object.keys(collapsedGroupsRef.current).filter(
      key => collapsedGroupsRef.current[key],
    );
    void saveMySidebar({
      position: persistedPosition.current,
      linkOrder: order,
      hidden,
      collapsedGroups: collapsed,
    }).catch(() => {
      /* la copia local permanece si falla el servidor */
    });
  }, []);

  const applyRemoteOrder = useCallback((order: string[]) => {
    persistedLinkOrder.current = order;
    setLinkOrder(order);
  }, []);

  const toggleGroup = useCallback((id: string) => {
    const next = {
      ...collapsedGroupsRef.current,
      [id]: !collapsedGroupsRef.current[id],
    };
    collapsedGroupsRef.current = next;
    setCollapsedGroups(next);
  }, []);

  // Reordena dentro de un grupo y reconstruye el orden global plano (el orden
  // guardado es una lista de hrefs; la agrupación se deriva al pintar).
  const handleReorderGroup = useCallback(
    (
      groups: SidebarLinkGroup[],
      orderedLinks: NavigationLink[],
      groupId: string,
      from: number,
      to: number,
      position: SidebarPosition,
    ) => {
      persistedPosition.current = position;
      const group = groups.find(item => item.id === groupId);
      if (!group || from === to) return;
      onExplicitChange?.();
      const nextGroup = [...group.links];
      const [moved] = nextGroup.splice(from, 1);
      nextGroup.splice(to, 0, moved);
      const order: string[] = [];
      for (const item of groups) {
        const links = item.id === groupId ? nextGroup : item.links;
        for (const link of links) order.push(link.href);
      }
      // Red de seguridad: incluir cualquier enlace no cubierto por los grupos.
      for (const link of orderedLinks) {
        if (!order.includes(link.href)) order.push(link.href);
      }
      persistOrder(order);
    },
    [persistOrder, onExplicitChange],
  );

  return useMemo(
    () => ({
      linkOrder,
      applyRemoteOrder,
      handleReorderGroup,
      collapsedGroups,
      toggleGroup,
    }),
    [linkOrder, applyRemoteOrder, handleReorderGroup, collapsedGroups, toggleGroup],
  );
}
