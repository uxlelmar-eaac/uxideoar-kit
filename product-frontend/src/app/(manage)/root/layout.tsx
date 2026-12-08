'use client';

import { useNotification } from '@/common/notifications/useNotification';
import PanelShellLayout from '@/modules/manager/components/PanelShellLayout';
import type { SidebarFooterAction } from '@/modules/manager/components/SidebarAdmin.footer';
import { exportAllUsers } from '@/modules/root/api/root-export.api';
import { ROOT_OPEN_CREATE_USER_EVENT } from '@/modules/root/model/root.events';
import { ROOT_APP_ROUTES } from '@/modules/root/model/root.panel';
import { joinCsvChunks } from '@/modules/root/utils/rootExport';
import { useRouter } from 'next/navigation';
import React, { useCallback, useMemo } from 'react';
import { HiArrowDownTray, HiPlus } from 'react-icons/hi2';

/** Descarga un texto como archivo (export CSV de usuarios). */
function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Shell del panel ROOT con la misma sidebar de los demás paneles
 * (posiciones, reorden, grupos, ocultar y tooltips incluidos) más dos
 * acciones rápidas en el pie: crear usuario y exportar el listado a CSV.
 */
export default function RootPanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { notify } = useNotification();

  const handleCreateUser = useCallback(() => {
    // Conserva la vista de papelera si se viene de ella; si ya estamos en
    // /root el push es no-op y el evento abre el modal directamente.
    const params = new URLSearchParams(window.location.search);
    const vista = params.get('vista') === 'papelera' ? '?vista=papelera&accion=crear' : '?accion=crear';
    router.push(`/root${vista}`);
    window.dispatchEvent(new CustomEvent(ROOT_OPEN_CREATE_USER_EVENT));
  }, [router]);

  const handleExportUsers = useCallback(async () => {
    const result = await exportAllUsers({ format: 'csv', includeDeleted: true });
    if (result.exported === 0) {
      notify('No hay usuarios para exportar', 'error');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    downloadTextFile(`usuarios-${stamp}.csv`, joinCsvChunks(result.csvChunks), 'text/csv');
    notify(
      result.incomplete
        ? `Exportados ${result.exported} de ${result.total} usuarios (incompleto: límite de seguridad)`
        : `Exportados ${result.exported} de ${result.total} usuarios`,
      result.incomplete ? 'error' : 'success',
    );
  }, [notify]);

  const footerExtraActions = useMemo<SidebarFooterAction[]>(
    () => [
      {
        id: 'root-create-user',
        label: 'Crear',
        title: 'Crear usuario',
        icon: <HiPlus size={15} aria-hidden />,
        onClick: handleCreateUser,
      },
      {
        id: 'root-export-users',
        label: 'Exportar',
        title: 'Exportar usuarios a CSV',
        icon: <HiArrowDownTray size={15} aria-hidden />,
        onClick: () => void handleExportUsers(),
      },
    ],
    [handleCreateUser, handleExportUsers],
  );

  return (
    <PanelShellLayout
      panelId="root"
      appRoutes={ROOT_APP_ROUTES}
      footerExtraActions={footerExtraActions}
    >
      {children}
    </PanelShellLayout>
  );
}
