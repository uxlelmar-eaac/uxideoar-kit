'use client';

import React, { useCallback, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

export interface ModalProps {
  open: boolean;
  /** Título accesible del diálogo (se enlaza con aria-labelledby). */
  title: string;
  /** Descripción opcional (se enlaza con aria-describedby). */
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Barra de acciones inferior. */
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Desactiva el cierre por Escape o por clic en el velo (p. ej. mientras guarda). */
  dismissible?: boolean;
  /** Envuelve el contenido en un <form> y lo envía con este manejador. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  /** Extra classes for the scrim and the panel; `Drawer` uses them to dock the panel to a side. */
  overlayClassName?: string;
  dialogClassName?: string;
  closeLabel?: string;
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Diálogo modal accesible.
 *
 * Implementa lo que NINGUNO de los 6 modales previos hacía:
 *  · trampa de foco (Tab y Shift+Tab circulan dentro del diálogo),
 *  · cierre con Escape,
 *  · bloqueo del scroll del <body> mientras está abierto,
 *  · `role="dialog"` + `aria-modal` + `aria-labelledby`,
 *  · devolución del foco al elemento que lo abrió al cerrarse,
 *  · se renderiza en un portal sobre <body>, por lo que ningún
 *    `overflow`/`transform` de un ancestro puede recortarlo.
 */
export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  dismissible = true,
  onSubmit,
  overlayClassName,
  dialogClassName,
  closeLabel = 'Cerrar diálogo',
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const autoId = useId();
  const titleId = `modal-title-${autoId}`;
  const descId = `modal-desc-${autoId}`;

  const requestClose = useCallback(() => {
    if (dismissible) onClose();
  }, [dismissible, onClose]);

  // Guarda quién abrió el modal y le devuelve el foco al cerrar.
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    return () => {
      openerRef.current?.focus?.();
    };
  }, [open]);

  // Bloquea el scroll del body compensando el ancho de la barra de scroll
  // para que el contenido no dé un salto lateral al abrir.
  useEffect(() => {
    if (!open) return;
    const { body, documentElement } = document;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
    };
  }, [open]);

  // Foco inicial dentro del diálogo.
  useEffect(() => {
    if (!open) return;
    const node = dialogRef.current;
    if (!node) return;
    const first = node.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node).focus();
  }, [open]);

  // Escape para cerrar + trampa de foco con Tab / Shift+Tab.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        requestClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const node = dialogRef.current;
      if (!node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        el => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, requestClose]);

  if (!open || typeof document === 'undefined') return null;

  const content = (
    <>
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </>
  );

  return createPortal(
    <div
      className={[styles.overlay, overlayClassName ?? ''].filter(Boolean).join(' ')}
      onMouseDown={e => {
        // Solo cierra si el clic empieza y termina en el velo.
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className={[styles.dialog, styles[size], dialogClassName ?? ''].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <div>
            <h2 className={styles.title} id={titleId}>
              {title}
            </h2>
            {description && (
              <p className={styles.description} id={descId}>
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label={closeLabel}
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </div>

        {onSubmit ? <form onSubmit={onSubmit}>{content}</form> : content}
      </div>
    </div>,
    document.body,
  );
}
