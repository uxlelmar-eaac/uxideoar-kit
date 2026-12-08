import React from 'react';
import styles from './Progress.module.css';

export type ProgressTone = 'brand' | 'accent' | 'success' | 'danger';

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export interface ProgressProps {
  /** 0–100; omit for an indeterminate bar. */
  value?: number;
  label: string;
  /** Shows the label and percentage above the bar. */
  showLabel?: boolean;
  tone?: ProgressTone;
  className?: string;
}

/** Linear progress bar for stages and renders. */
export function Progress({ value, label, showLabel = false, tone = 'brand', className }: ProgressProps) {
  const percent = value === undefined ? undefined : clampPercent(value);
  return (
    <div className={[styles.root, className ?? ''].filter(Boolean).join(' ')} data-tone={tone}>
      {showLabel && (
        <div className={styles.header}>
          <span>{label}</span>
          {percent !== undefined && <span className={styles.value}>{percent}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className={[styles.track, percent === undefined ? styles.indeterminate : ''].filter(Boolean).join(' ')}
      >
        <span
          className={styles.fill}
          style={percent === undefined ? undefined : ({ '--progress': `${percent}%` } as React.CSSProperties)}
        />
      </div>
    </div>
  );
}

export interface ProgressRingProps {
  value: number;
  label: string;
  size?: number;
  tone?: ProgressTone;
  className?: string;
}

/** Circular progress with the percentage in the middle (live render). */
export function ProgressRing({ value, label, size = 56, tone = 'brand', className }: ProgressRingProps) {
  const percent = clampPercent(value);
  const radius = 15.9155;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      data-tone={tone}
      className={[styles.ring, className ?? ''].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className={styles.ringTrack} cx="18" cy="18" r={radius} />
        <circle className={styles.ringFill} cx="18" cy="18" r={radius} pathLength={100} strokeDasharray={`${percent} 100`} />
      </svg>
      <span className={styles.ringValue}>{percent}%</span>
    </div>
  );
}
