'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './Modal.module.css';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Botón principal (acción confirmada). */
  confirmLabel?: string;
  /** Texto exacto que el usuario debe escribir para habilitar la confirmación. */
  confirmPhrase?: string;
  confirmPlaceholder?: string;
  /** Texto del botón cancelar. */
  cancelLabel?: string;
  onConfirm?: () => void;
  /** La confirmación está en curso (muestra spinner y deshabilita). */
  loading?: boolean;
  children: React.ReactNode;
}

/**
 * Modal accesible del panel: portal al body, cierre con Escape, foco atrapado
 * de forma simple y, si hay `confirmPhrase`, el botón principal solo se
 * habilita al escribir la frase exacta (zona peligrosa).
 */
export function Modal({
  open,
  onClose,
  title,
  confirmLabel,
  confirmPhrase,
  confirmPlaceholder = '',
  cancelLabel = 'Cancelar',
  onConfirm,
  loading = false,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = React.useState('');

  useEffect(() => {
    if (!open) {
      setTyped('');
      return;
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open)
      dialogRef.current?.querySelector<HTMLElement>('input, button')?.focus();
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const phraseMatches = confirmPhrase === undefined || typed === confirmPhrase;

  return createPortal(
    <div
      className={styles.backdrop}
      onMouseDown={event => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        role='dialog'
        aria-modal='true'
        aria-label={title}
        className={styles.dialog}
      >
        <h2 className={styles.title}>{title}</h2>
        <div className={styles.body}>{children}</div>
        {confirmPhrase !== undefined && (
          <input
            className={styles.phrase}
            value={typed}
            placeholder={confirmPlaceholder || confirmPhrase}
            onChange={event => setTyped(event.target.value)}
            aria-label={`Escribe ${confirmPhrase} para confirmar`}
          />
        )}
        {(onConfirm || confirmLabel) && (
          <footer className={styles.footer}>
            <Button variant='ghost' onClick={onClose} disabled={loading}>
              {cancelLabel}
            </Button>
            {onConfirm && (
              <Button
                variant='danger'
                onClick={onConfirm}
                loading={loading}
                disabled={!phraseMatches || loading}
              >
                {confirmLabel ?? 'Confirmar'}
              </Button>
            )}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
