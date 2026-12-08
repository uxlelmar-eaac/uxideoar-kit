'use client';

import React from 'react';
import styles from './Switch.module.css';

export interface SwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> {
  label: React.ReactNode;
  description?: React.ReactNode;
}

/** On/off toggle for settings that apply immediately; a native checkbox with `role="switch"`. */
export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, description, className, ...rest },
  ref,
) {
  return (
    <label className={[styles.root, className ?? ''].filter(Boolean).join(' ')}>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      <input {...rest} ref={ref} type="checkbox" role="switch" className={styles.input} />
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
    </label>
  );
});
