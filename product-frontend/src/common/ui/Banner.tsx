import React from 'react';
import styles from './Banner.module.css';

export type BannerTone = 'info' | 'warning' | 'error';

export interface BannerProps {
  children: React.ReactNode;
  tone?: BannerTone;
  /** One button at the trailing edge (e.g. «Conectar», «Reintentar»). */
  action?: React.ReactNode;
  className?: string;
}

/** Full-width notice at the top of a view (libadwaita `Banner`). */
export function Banner({ children, tone = 'info', action, className }: BannerProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={[styles.root, styles[tone], className ?? ''].filter(Boolean).join(' ')}
    >
      <p className={styles.text}>{children}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
