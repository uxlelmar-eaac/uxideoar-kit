'use client';

import React from 'react';
import styles from './Checkbox.module.css';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  description?: React.ReactNode;
}

/** Native checkbox with a token-colored box; the whole row is the click target. */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, ...rest },
  ref,
) {
  return (
    <label className={[styles.root, className ?? ''].filter(Boolean).join(' ')}>
      <input {...rest} ref={ref} type="checkbox" className={styles.input} />
      <span className={styles.box} aria-hidden="true">
        <span className={styles.check} />
      </span>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
    </label>
  );
});
