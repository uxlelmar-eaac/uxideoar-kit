/**
 * Active toasts. Each one fades out and is removed after its duration;
 * `removeNotification` is wrapped in `useCallback` so the timer effect does not loop.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HiCheckCircle, HiExclamationTriangle, HiXCircle, HiXMark } from 'react-icons/hi2';
import { Button } from '@/common/ui/Button';
import { IconButton } from '@/common/ui/IconButton';
import type { NotificationType } from './notification.types';
import { useNotification } from './useNotification';
import styles from './notification.module.css';

const DEFAULT_VISIBLE_MS = 2500;
const FADE_MS = 1500;

const ICONS: Record<NotificationType, React.ReactNode> = {
  success: <HiCheckCircle />,
  error: <HiXCircle />,
  alert: <HiExclamationTriangle />,
};

export const NotificationContainer: React.FC = () => {
  const { notifications, removeNotification } = useNotification();
  const [fading, setFading] = useState<Record<string, boolean>>({});
  const timeouts = useRef<Record<string, NodeJS.Timeout>>({});

  const stableRemoveNotification = useCallback((id: string) => removeNotification(id), [removeNotification]);

  useEffect(() => {
    notifications.forEach(n => {
      if (timeouts.current[n.id]) return;
      const visibleMs = typeof n.durationMs === 'number' ? n.durationMs : DEFAULT_VISIBLE_MS;
      timeouts.current[n.id] = setTimeout(() => {
        setFading(prev => ({ ...prev, [n.id]: true }));
        setTimeout(() => {
          stableRemoveNotification(n.id);
          setFading(prev => {
            const copy = { ...prev };
            delete copy[n.id];
            return copy;
          });
          delete timeouts.current[n.id];
        }, FADE_MS);
      }, visibleMs);
    });
    return () => {
      Object.values(timeouts.current).forEach(clearTimeout);
      timeouts.current = {};
    };
  }, [notifications, stableRemoveNotification]);

  return (
    // Live region: screen readers announce each new toast; errors use role="alert".
    <div className={styles.container} role="status" aria-live="polite" aria-atomic="false">
      {notifications.map(n => (
        <div
          key={n.id}
          data-type={n.type}
          className={[styles.notification, fading[n.id] ? styles['fade-out'] : ''].filter(Boolean).join(' ')}
        >
          <span className={styles.icon} aria-hidden="true">
            {ICONS[n.type]}
          </span>
          <span className={styles.message} role={n.type === 'error' ? 'alert' : undefined}>
            {n.message}
          </span>
          {n.actions && n.actions.length > 0 && (
            <div className={styles.actions}>
              {n.actions.map((action, index) => (
                <Button key={index} variant="secondary" size="sm" onClick={action.onClick}>
                  {action.label}
                </Button>
              ))}
            </div>
          )}
          <IconButton
            aria-label="Cerrar notificación"
            icon={<HiXMark />}
            size="sm"
            className={styles.close}
            onClick={() => removeNotification(n.id)}
          />
        </div>
      ))}
    </div>
  );
};
