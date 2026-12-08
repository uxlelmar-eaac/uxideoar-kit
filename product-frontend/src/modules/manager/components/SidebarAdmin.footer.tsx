'use client';

import React, { useMemo } from 'react';
import { HiArrowRightOnRectangle, HiCheck } from 'react-icons/hi2';
import { isKitLocalMode } from '@/common/core/access/kitLocalMode';
import { siteConfig } from '@/site.config';
import footerStyles from '../styles/SidebarClient.footer.module.css';
import styles from '../styles/SidebarClient.shell.module.css';

/**
 * Acción extra del pie (p. ej. Crear usuario / Exportar en el panel ROOT).
 * El panel la aporta por props; la sidebar solo la pinta y ejecuta el run con
 * el manejo de errores común (`onExtraAction`).
 */
export interface SidebarFooterAction {
  id: string;
  label: string;
  title?: string;
  icon: React.ReactNode;
  onClick: () => void | Promise<void>;
}

interface SidebarFooterProps {
  editMode: boolean;
  onLogout: () => void;
  /** Ends the reorder started from Profile -> Preferences. */
  onFinishEdit: () => void;
  extraActions?: SidebarFooterAction[];
  onExtraAction?: (run: () => void | Promise<void>) => void;
}

/** Footer: log out (plus panel extras); moving, reordering and hiding live in Profile (D5). */
export function SidebarFooter({
  editMode,
  onLogout,
  onFinishEdit,
  extraActions = [],
  onExtraAction,
}: SidebarFooterProps) {
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const showLogout = !isKitLocalMode();
  return (
    <div className={styles.footer}>
      <div className={footerStyles.footerActions}>
        {showLogout ? (
          <button type="button" className={footerStyles.footerBtn} onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión">
            <HiArrowRightOnRectangle size={15} aria-hidden />
            <span className={footerStyles.footerBtnLabel}>Salir</span>
          </button>
        ) : null}
        {editMode && (
          <button
            type="button"
            className={`${footerStyles.footerBtn} ${footerStyles.footerBtnEdit} ${footerStyles.footerBtnActive}`}
            onClick={onFinishEdit}
            aria-label="Terminar edición del menú"
            title="Terminar edición del menú"
          >
            <HiCheck size={15} aria-hidden />
            <span className={footerStyles.footerBtnLabel}>Listo</span>
          </button>
        )}
        {extraActions.map(action => (
          <button
            key={action.id}
            type="button"
            className={`${footerStyles.footerBtn} ${footerStyles.footerBtnExtra}`}
            onClick={() => onExtraAction?.(action.onClick)}
            aria-label={action.title ?? action.label}
            title={action.title ?? action.label}
          >
            {action.icon}
            <span className={footerStyles.footerBtnLabel}>{action.label}</span>
          </button>
        ))}
      </div>
      <div className={styles.footerCopyright}>
        &copy; {currentYear} {siteConfig.name}
      </div>
    </div>
  );
}
