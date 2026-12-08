import React from 'react';
import styles from './Spinner.module.css';

export type SpinnerSize = 'sm' | 'md' | 'lg';

export interface SpinnerProps {
  size?: SpinnerSize;
  /** Announced to screen readers; omit when a nearby text already says what is loading. */
  label?: string;
  className?: string;
}

/** Loading indicator; inherits the text color of its container. */
export function Spinner({ size = 'md', label, className }: SpinnerProps) {
  const classes = [styles.spinner, styles[size], className ?? ''].filter(Boolean).join(' ');
  if (!label) return <span className={classes} aria-hidden="true" />;
  return (
    <span role="status" className={styles.wrapper}>
      <span className={classes} aria-hidden="true" />
      <span className={styles.visuallyHidden}>{label}</span>
    </span>
  );
}
