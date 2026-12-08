import React from 'react';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  variant?: 'text' | 'block' | 'circle';
  /** Any CSS length; defaults depend on the variant. */
  width?: string;
  height?: string;
  /** Number of text lines (variant `text`). */
  lines?: number;
  className?: string;
}

/** Placeholder shape while a list loads; hidden from assistive tech (announce loading elsewhere). */
export function Skeleton({ variant = 'text', width, height, lines = 1, className }: SkeletonProps) {
  const style = { '--skeleton-width': width, '--skeleton-height': height } as React.CSSProperties;
  const classes = [styles.skeleton, styles[variant], className ?? ''].filter(Boolean).join(' ');
  if (variant === 'text' && lines > 1) {
    return (
      <span className={styles.stack} aria-hidden="true">
        {Array.from({ length: lines }, (_, index) => (
          <span key={index} className={classes} style={index === lines - 1 ? { '--skeleton-width': '60%' } as React.CSSProperties : style} />
        ))}
      </span>
    );
  }
  return <span className={classes} style={style} aria-hidden="true" />;
}
