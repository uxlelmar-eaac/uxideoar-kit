import React from 'react';
import styles from './HeaderBar.module.css';

export interface HeaderBarProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Navigation (back) and secondary controls, at the leading edge. */
  start?: React.ReactNode;
  /** The suggested action and the menu button, at the trailing edge. */
  end?: React.ReactNode;
  /** Thin progress line under the bar while a long task runs. */
  busy?: boolean;
  /** `start` puts the title right after the leading controls instead of centering it. */
  titleAlign?: 'center' | 'start';
  className?: string;
}

/**
 * GNOME-style header bar: a centered title with its subtitle, leading
 * navigation and trailing actions. Keeps one screen focused on one task.
 */
export function HeaderBar({
  title,
  subtitle,
  start,
  end,
  busy = false,
  titleAlign = 'center',
  className,
}: HeaderBarProps) {
  return (
    <header
      className={[styles.root, className ?? ''].filter(Boolean).join(' ')}
      data-title-align={titleAlign}
      aria-busy={busy || undefined}
    >
      <div className={styles.start}>{start}</div>
      <div className={styles.titles}>
        <h1 className={styles.title} title={typeof title === 'string' ? title : undefined}>
          {title}
        </h1>
        {subtitle && (
          <p className={styles.subtitle} title={typeof subtitle === 'string' ? subtitle : undefined}>
            {subtitle}
          </p>
        )}
      </div>
      <div className={styles.end}>{end}</div>
      {busy && <span className={styles.progress} aria-hidden="true" />}
    </header>
  );
}
