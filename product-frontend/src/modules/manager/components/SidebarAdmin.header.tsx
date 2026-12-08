'use client';

import React from 'react';
import { HiBars3, HiShieldCheck, HiXMark } from 'react-icons/hi2';
import type { Client } from '@/modules/auth/types/client.types';
import { DefaultAvatar } from '@/common/ui';
import headerStyles from '../styles/SidebarClient.navheader.module.css';
import styles from '../styles/SidebarClient.shell.module.css';

interface SidebarHeaderProps {
  open: boolean;
  loading: boolean;
  errorMessage: string | null;
  client: Client | null;
  isRoot: boolean;
  onOpen: () => void;
  onClose: () => void;
  closeBtnRef: React.RefObject<HTMLButtonElement | null>;
}

/** Cabecera: botón de riel, avatar/cuenta y cierre (port de uxideoar). */
export function SidebarHeader({
  open,
  loading,
  errorMessage,
  client,
  isRoot,
  onOpen,
  onClose,
  closeBtnRef,
}: SidebarHeaderProps) {
  return (
    <div className={headerStyles.header}>
      <button
        type="button"
        className={`${headerStyles.expandBtn}${open ? ` ${styles.hidden}` : ''}`}
        onClick={onOpen}
        aria-label="Abrir menú"
        title="Abrir menú"
      >
        <HiBars3 size={20} aria-hidden />
      </button>
      <DefaultAvatar className={headerStyles.logo} size={48} />
      <div className={headerStyles.headerMeta}>
        {loading ? (
          <p className={headerStyles.clientName}>Cargando…</p>
        ) : errorMessage ? (
          <p className={headerStyles.clientName}>{errorMessage}</p>
        ) : client ? (
          <>
            <p className={headerStyles.clientName}>
              {String(client.username || client.name || 'Usuario')}
            </p>
            <span className={headerStyles.clientEmail}>{client.email}</span>
          </>
        ) : (
          <p className={headerStyles.clientName}>Panel</p>
        )}
        {isRoot ? (
          <span className={headerStyles.rootBadge} title="Acceso total a la plataforma">
            <HiShieldCheck size={13} aria-hidden /> ROOT · control total
          </span>
        ) : null}
      </div>
      <button
        ref={closeBtnRef}
        className={`${styles.closeBtn}${open ? '' : ' ' + styles.hidden}`}
        aria-label="Cerrar menú"
        onClick={onClose}
        type="button"
        title="Cerrar menú"
      >
        <HiXMark size={16} aria-hidden />
      </button>
    </div>
  );
}
