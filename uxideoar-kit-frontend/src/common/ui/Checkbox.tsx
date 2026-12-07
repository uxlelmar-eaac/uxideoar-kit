'use client';

import React from 'react';
import styles from './Checkbox.module.css';

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Texto al lado de la casilla. */
  label: string;
}

/** Casilla de verificación del panel (objetivo táctil amplio). */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  function Checkbox({ label, id, className, ...rest }, ref) {
    const inputId =
      id ?? `checkbox-${label.replace(/\s+/g, '-').toLowerCase()}`;
    return (
      <span className={[styles.row, className ?? ''].filter(Boolean).join(' ')}>
        <input
          ref={ref}
          id={inputId}
          type='checkbox'
          className={styles.box}
          {...rest}
        />
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      </span>
    );
  },
);
