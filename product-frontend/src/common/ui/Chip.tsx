'use client';

import React from 'react';
import styles from './Chip.module.css';

export interface ChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  /** Toggle chips expose `aria-pressed`; plain chips act as suggestion buttons. */
  selected?: boolean;
  icon?: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
}

/** Compact choice for styles, looks, voices and chat suggestions. */
export const Chip = React.forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  { selected, icon, onRemove, removeLabel = 'Quitar', className, children, type = 'button', ...rest },
  ref,
) {
  const chip = (
    <button
      {...rest}
      ref={ref}
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      className={[styles.chip, selected ? styles.selected : '', onRemove ? styles.removable : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      {icon && (
        <span aria-hidden="true" className={styles.icon}>
          {icon}
        </span>
      )}
      {children}
    </button>
  );
  if (!onRemove) return chip;
  return (
    <span className={styles.withRemove}>
      {chip}
      <button type="button" className={styles.remove} onClick={onRemove} aria-label={removeLabel}>
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
});

export interface ChipGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Accessible name of the group. */
  label: string;
}

export function ChipGroup({ label, className, children, ...rest }: ChipGroupProps) {
  return (
    <div {...rest} role="group" aria-label={label} className={[styles.group, className ?? ''].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
}
