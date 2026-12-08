'use client';

import { PanelGuard } from '@/common/core/access';
import type { PanelId } from '@/common/core/access/types';
import styles from '@/modules/manager/styles/layout-shell.module.css';
import RenderActivityDock from '@/modules/studio/components/RenderActivityDock';
import MobileBottomNav from './MobileBottomNav';
import SidebarAdmin, { type SidebarAdminProps } from './SidebarAdmin';
import type { SidebarFooterAction } from './SidebarAdmin.footer';

export interface PanelShellLayoutProps {
  /** Panel que protege el guard (`admin`, `manager`, `auditor`…). */
  panelId: PanelId;
  /** Rutas que pinta el menú lateral. Por defecto, las del panel admin. */
  appRoutes?: SidebarAdminProps['appRoutes'];
  /** Botones extra del pie de la sidebar (solo los usa quien los aporta). */
  footerExtraActions?: SidebarFooterAction[];
  children: React.ReactNode;
}

/**
 * Shell común de los paneles con menú lateral.
 *
 * Sustituye a `AdminShellLayout`, `ManagerShellLayout` y `AuditorShellLayout`,
 * que eran el MISMO componente y solo se diferenciaban en el `panelId` y en las
 * rutas del menú. El guard es el genérico `PanelGuard`: los antiguos wrappers
 * por panel ya no existen.
 */
export default function PanelShellLayout({
  panelId,
  appRoutes,
  footerExtraActions,
  children,
}: PanelShellLayoutProps) {
  // End users get a bottom tab bar on phones (D4); ROOT, manager and auditor keep the rail.
  const bottomNav = appRoutes?.base === '/app';
  return (
    <PanelGuard panelId={panelId}>
      <div className={styles.shell} data-bottom-nav={bottomNav ? 'true' : undefined}>
        <SidebarAdmin
          appRoutes={appRoutes}
          footerExtraActions={footerExtraActions}
          bottomNav={bottomNav}
        />
        <div className={styles.column}>
          {bottomNav && <MobileBottomNav />}
          <main className={styles.content}>{children}</main>
          {/* Renders keep going on the server; their progress follows the user across sections. */}
          {bottomNav && <RenderActivityDock />}
        </div>
      </div>
    </PanelGuard>
  );
}
