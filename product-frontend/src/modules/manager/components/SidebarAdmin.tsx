'use client';

import { LOGIN_PATH } from '@/common/core/access';
import { useNotification } from '@/common/notifications/useNotification';
import type { Client } from '@/modules/auth/types/client.types';
import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HiBars3, HiPlus } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { postAuthLogout } from '../api/auth-session.api';
import { useManagerCurrentUser } from '../hooks/useManagerCurrentUser';
import { ADMIN_APP_ROUTES } from '@/modules/admin/model/admin.panel';
import navStyles from '../styles/SidebarClient.nav.module.css';
import positionStyles from '../styles/SidebarClient.position.module.css';
import styles from '../styles/SidebarClient.shell.module.css';
import { SidebarFooter, type SidebarFooterAction } from './SidebarAdmin.footer';
import { SidebarGroups } from './SidebarGroups';
import { SidebarHeader } from './SidebarAdmin.header';
import {
  buildSidebarLinks,
  groupSidebarLinks,
  orderSidebarLinks,
  type AppRoutes,
  type RenderLinkDeps,
} from './SidebarAdmin.links';
import { useSidebarOrder } from './SidebarAdmin.order';
import { useSidebarPosition } from './SidebarAdmin.position';
import { SidebarTooltip, type SidebarTooltipState } from './SidebarAdmin.tooltip';
import {
  isSidebarNavActive,
  type SidebarLink,
  type SidebarPosition,
} from './SidebarAdmin.types';

/** Profile -> Preferences drives the bar through window events (D5). */
export const SIDEBAR_COMMAND_EVENT = 'uxideoar:sidebar-command';
export const SIDEBAR_STATE_EVENT = 'uxideoar:sidebar-state';
export type SidebarCommand = 'cycle-position' | 'toggle-edit' | 'hide' | 'show' | 'sync';
export interface SidebarStateDetail {
  position: SidebarPosition;
  hidden: boolean;
  editMode: boolean;
}

const SidebarEditList = dynamic(() => import('./SidebarEditList'), {
  ssr: false,
  loading: () => null,
});

export type SidebarAdminProps = {
  /** Rutas del shell (admin vs manager). Por defecto panel admin. */
  appRoutes?: AppRoutes;
  /** Botones extra del pie (p. ej. Crear/Exportar en ROOT). */
  footerExtraActions?: SidebarFooterAction[];
  /** On phones the end-user panel uses `MobileBottomNav` instead of this bar. */
  bottomNav?: boolean;
};

const SidebarAdmin: React.FC<SidebarAdminProps> = ({
  appRoutes = ADMIN_APP_ROUTES,
  footerExtraActions = [],
  bottomNav = false,
}) => {
  const { data: client, isPending: loading, error: queryError } = useManagerCurrentUser();
  const errorMessage = queryError instanceof Error ? queryError.message : queryError ? String(queryError) : null;

  const [userRole, setUserRole] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [tooltip, setTooltip] = useState<SidebarTooltipState | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useNotification();

  const {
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
  } = useSidebarPosition();
  const order = useSidebarOrder({ onExplicitChange: markExplicitChange });

  // Hydrate the order once per received value, or every reorder would re-apply it.
  const appliedInitialOrder = useRef<string[] | null>(null);
  useEffect(() => {
    if (initialLinkOrder && appliedInitialOrder.current !== initialLinkOrder) {
      appliedInitialOrder.current = initialLinkOrder;
      order.applyRemoteOrder(initialLinkOrder);
    }
  }, [initialLinkOrder, order]);

  useEffect(() => {
    if (client) setUserRole(typeof (client as Client).role === 'string' ? (client as Client).role : null);
  }, [client]);

  const baseLinks = useMemo(() => buildSidebarLinks(appRoutes, client as Client | null), [appRoutes, client]);
  const orderedLinks = useMemo(() => orderSidebarLinks(baseLinks, order.linkOrder), [baseLinks, order.linkOrder]);
  const groupedLinks = useMemo(() => groupSidebarLinks(orderedLinks, userRole), [orderedLinks, userRole]);

  const handleLinkClick = useCallback(() => isMobileView && setOpen(false), [isMobileView, setOpen]);

  useEffect(() => {
    if (isMobileView && open) closeBtnRef.current?.focus();
  }, [isMobileView, open]);

  // Click fuera (móvil) y ESC.
  useEffect(() => {
    if (!open || !isMobileView) return;
    const handleOutside = (e: MouseEvent) => {
      const sidebar = document.getElementById('sidebar-client');
      const target = e.target as Node | null;
      if (sidebar && target && !sidebar.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, isMobileView, setOpen]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [setOpen]);

  const handleLogout = useCallback(async () => {
    try {
      await postAuthLogout();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Error al cerrar sesión', 'error');
    } finally {
      // Always leave the panel; /login no longer auto-restores a stale session.
      queryClient.clear();
      router.replace(LOGIN_PATH);
      router.refresh();
    }
  }, [router, queryClient, notify]);

  const handleWhatsAppClick = useCallback(
    (phoneNumber?: string, message?: string) => {
      const phone = (phoneNumber ?? '').trim();
      if (!phone) {
        notify('Contacto no disponible', 'error');
        return;
      }
      const text = encodeURIComponent(message ?? 'Hola, ¿podrían ayudarme?');
      window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener,noreferrer');
      if (isMobileView) setOpen(false);
    },
    [isMobileView, setOpen, notify],
  );

  const handleExternalClick = useCallback((href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer');
    if (isMobileView) setOpen(false);
  }, [isMobileView, setOpen]);

  const handleActionClick = useCallback(
    async (run: () => void | Promise<void>) => {
      try {
        await run();
        if (isMobileView) setOpen(false);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Error al ejecutar la acción', 'error');
      }
    },
    [notify, isMobileView, setOpen],
  );

  const toggleEditMode = useCallback(() => {
    setEditMode(v => !v);
    if (!isMobileView) setOpen(true);
  }, [isMobileView, setOpen]);

  const publishState = useRef(() => {});
  publishState.current = () => {
    const detail: SidebarStateDetail = { position, hidden, editMode };
    window.dispatchEvent(new CustomEvent(SIDEBAR_STATE_EVENT, { detail }));
  };
  useEffect(() => publishState.current(), [position, hidden, editMode]);

  useEffect(() => {
    const actions: Record<SidebarCommand, () => void> = {
      'cycle-position': cyclePosition,
      'toggle-edit': toggleEditMode,
      hide: hideSidebar,
      show: showSidebar,
      sync: () => publishState.current(),
    };
    const onCommand = (event: Event) => actions[(event as CustomEvent<SidebarCommand>).detail]?.();
    window.addEventListener(SIDEBAR_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(SIDEBAR_COMMAND_EVENT, onCommand);
  }, [cyclePosition, toggleEditMode, hideSidebar, showSidebar]);

  const handleReorderGroup = useCallback(
    (groupId: string, from: number, to: number) => {
      order.handleReorderGroup(groupedLinks, orderedLinks, groupId, from, to, position);
    },
    [order, groupedLinks, orderedLinks, position],
  );

  // Rail/strip tooltips render outside the aside so they are not clipped.
  const showLinkTooltip = !open || position === 'top' || position === 'bottom';
  const revealTooltip = useCallback(
    (
      event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
      link: SidebarLink,
    ) => {
      if (!showLinkTooltip) return;
      setTooltip({
        label: link.label,
        description: link.description,
        rect: event.currentTarget.getBoundingClientRect(),
      });
    },
    [showLinkTooltip],
  );
  const hideTooltip = useCallback(() => setTooltip(null), []);

  useEffect(() => setTooltip(null), [open, position, hidden]);

  const linkDeps: RenderLinkDeps = useMemo(
    () => ({
      pathname,
      showTooltip: showLinkTooltip,
      revealTooltip,
      hideTooltip,
      onNavigate: handleLinkClick,
      onWhatsApp: handleWhatsAppClick,
      onExternal: handleExternalClick,
      onAction: handleActionClick,
    }),
    [pathname, showLinkTooltip, revealTooltip, hideTooltip, handleLinkClick, handleWhatsAppClick, handleExternalClick, handleActionClick],
  );

  const isRoot = (userRole || '').trim().toUpperCase() === 'ROOT';

  if (bottomNav && isMobileView) return null;

  return (
    <>
      <aside
        id="sidebar-client"
        data-sidebar-position={position}
        // Horizontal strips have no rail: both rule sets would tie on specificity.
        data-sidebar-rail={
          !open && !isMobileView && !hidden && position !== 'top' && position !== 'bottom'
            ? 'true'
            : undefined
        }
        data-open={open ? 'true' : 'false'}
        data-hidden={hidden ? 'true' : 'false'}
        className={
          `${styles.sidebar}` +
          (hidden
            ? ` ${positionStyles.hiddenSidebar}`
            : open
              ? ` ${styles.open}`
              : ` ${positionStyles.rail}`)
        }
        tabIndex={-1}
        aria-label="Menú lateral"
        aria-hidden={hidden ? true : undefined}
      >
        <SidebarHeader
          open={open}
          loading={loading}
          errorMessage={errorMessage}
          client={client as Client | null}
          isRoot={isRoot}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          closeBtnRef={closeBtnRef}
        />

        {appRoutes.base === '/app' && (
          <Button asChild variant="accent" size="sm" className={navStyles.newVideo}>
            <Link href="/app/studio" onClick={handleLinkClick} aria-label="Nuevo video">
              <HiPlus aria-hidden />
              <span className={navStyles.newVideoLabel}>Nuevo video</span>
            </Link>
          </Button>
        )}

        <nav className={navStyles.nav} aria-label="Navegación principal" onScroll={hideTooltip}>
          {editMode ? (
            <SidebarEditList
              groups={groupedLinks}
              isActive={(href, highlightActive) =>
                isSidebarNavActive(pathname, href, highlightActive)
              }
              onNavigate={handleLinkClick}
              onReorder={handleReorderGroup}
            />
          ) : (
            <SidebarGroups
              groups={groupedLinks}
              collapsedGroups={order.collapsedGroups}
              onToggleGroup={order.toggleGroup}
              linkDeps={linkDeps}
            />
          )}
        </nav>

        <SidebarFooter
          editMode={editMode}
          onLogout={handleLogout}
          onFinishEdit={toggleEditMode}
          extraActions={footerExtraActions}
          onExtraAction={handleActionClick}
        />
      </aside>

      {open && isMobileView && !hidden && (
        <button
          type="button"
          className={positionStyles.overlay}
          onClick={() => setOpen(false)}
          aria-label="Cerrar menú lateral"
        />
      )}
      {hidden && (
        <button
          type="button"
          className={styles.fab}
          onClick={showSidebar}
          aria-label="Mostrar el menú lateral"
          title="Mostrar el menú lateral"
        >
          <HiBars3 size={22} aria-hidden />
        </button>
      )}
      {tooltip && showLinkTooltip ? (
        <SidebarTooltip tooltip={tooltip} position={position} />
      ) : null}
    </>
  );
};

export default SidebarAdmin;
