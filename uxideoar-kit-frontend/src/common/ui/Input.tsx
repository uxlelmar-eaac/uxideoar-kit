'use client';

import React from 'react';
import styles from './Input.module.css';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Etiqueta visible encima del campo. */
  label: string;
  /** Texto de ayuda bajo el campo. */
  hint?: string;
  error?: string;
}

/** Campo de texto del panel con etiqueta y ayuda accesible. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ label, hint, error, id, className, ...rest }, ref) {
    const inputId = id ?? `input-${label.replace(/\s+/g, '-').toLowerCase()}`;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    return (
      <div
        className={[styles.field, className ?? ''].filter(Boolean).join(' ')}
      >
        <label className={styles.label} htmlFor={inputId}>
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          className={styles.input}
          aria-describedby={
            [hintId, errorId].filter(Boolean).join(' ') || undefined
          }
          aria-invalid={error ? true : undefined}
          {...rest}
        />
        {hint && (
          <span id={hintId} className={styles.hint}>
            {hint}
          </span>
        )}
        {error && (
          <span id={errorId} className={styles.error} role='alert'>
            {error}
          </span>
        )}
      </div>
    );
  },
);
