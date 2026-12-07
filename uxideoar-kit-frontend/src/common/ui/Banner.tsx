import React from 'react';
import styles from './Banner.module.css';

export type BannerTone = 'info' | 'success' | 'warning' | 'error';

export interface BannerProps {
  tone?: BannerTone;
  title?: string;
  children: React.ReactNode;
}

/** Aviso contextual (éxito, error, advertencia, información). */
export function Banner({ tone = 'info', title, children }: BannerProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={[styles.banner, styles[tone]].join(' ')}
    >
      {title && <strong className={styles.title}>{title}</strong>}
      <div className={styles.text}>{children}</div>
    </div>
  );
}
