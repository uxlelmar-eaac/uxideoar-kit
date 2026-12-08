'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import styles from './Toast.module.css';

export interface ToastOptions {
  message: string;
  /** One action, e.g. «Deshacer». */
  actionLabel?: string;
  onAction?: () => void;
  /** Called when the toast leaves without its action being used. */
  onDismiss?: () => void;
  timeoutMs?: number;
}

type ShownToast = ToastOptions & { key: number };

interface ToastApi {
  show: (options: ToastOptions) => void;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const ToastContext = createContext<ToastApi>({ show: () => undefined });

/** Shows one toast at a time at the bottom of the screen (libadwaita `ToastOverlay`). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ShownToast | null>(null);
  const currentRef = useRef<ShownToast | null>(null);
  const counter = useRef(0);

  const dismiss = useCallback((acted: boolean) => {
    const current = currentRef.current;
    currentRef.current = null;
    setToast(null);
    if (current && !acted) current.onDismiss?.();
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const previous = currentRef.current;
    counter.current += 1;
    const next = { ...options, key: counter.current };
    currentRef.current = next;
    setToast(next);
    previous?.onDismiss?.();
  }, []);

  useEffect(() => () => currentRef.current?.onDismiss?.(), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => dismiss(false), toast.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {toast && (
          <div key={toast.key} className={styles.toast}>
            <span className={styles.message}>{toast.message}</span>
            {toast.actionLabel && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  toast.onAction?.();
                  dismiss(true);
                }}
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
