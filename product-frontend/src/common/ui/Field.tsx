'use client';

import React, { useId } from 'react';
import styles from './Field.module.css';

/** Props the control must spread to be wired to its label, hint and error. */
export interface FieldControlProps {
  id: string;
  required?: boolean;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
  className: string;
}

export interface FieldProps {
  label: React.ReactNode;
  hint?: React.ReactNode;
  /** Error text; marks the control invalid and is announced when it appears. */
  error?: React.ReactNode;
  required?: boolean;
  /** Forces an id; generated with `useId` otherwise. */
  id?: string;
  /** Hides the label visually while keeping it for screen readers. */
  hideLabel?: boolean;
  className?: string;
  children: (control: FieldControlProps) => React.ReactNode;
}

/** Label + control + hint + error with `htmlFor` and `aria-describedby` already wired. */
export function Field({ label, hint, error, required, id, hideLabel, className, children }: FieldProps) {
  const autoId = useId();
  const controlId = id ?? `field-${autoId}`;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={[styles.field, className ?? ''].filter(Boolean).join(' ')}>
      <label className={hideLabel ? styles.visuallyHidden : styles.label} htmlFor={controlId}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children({
        id: controlId,
        required,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        className: [styles.control, error ? styles.invalid : ''].filter(Boolean).join(' '),
      })}

      {hint && (
        <span className={`${styles.message} ${styles.hint}`} id={hintId}>
          {hint}
        </span>
      )}

      <span className={`${styles.message} ${styles.error}`} id={errorId} role="alert">
        {error}
      </span>
    </div>
  );
}

export function joinClassNames(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ');
}
