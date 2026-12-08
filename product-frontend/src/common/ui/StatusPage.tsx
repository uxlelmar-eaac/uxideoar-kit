import React from 'react';
import styles from './StatusPage.module.css';

export interface StatusPageProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  /** Usually the one suggested action that gets the user going. */
  children?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/** Full-area empty, error or welcome state (libadwaita `StatusPage`). */
export function StatusPage({ icon, title, description, children, compact = false, className }: StatusPageProps) {
  return (
    <div className={[styles.root, compact ? styles.compact : '', className ?? ''].filter(Boolean).join(' ')}>
      {icon && (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <h2 className={styles.title}>{title}</h2>
      {description && <p className={styles.description}>{description}</p>}
      {children && <div className={styles.children}>{children}</div>}
    </div>
  );
}
