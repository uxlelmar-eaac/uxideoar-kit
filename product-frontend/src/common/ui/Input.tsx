'use client';

import React from 'react';
import { Field, joinClassNames } from './Field';
import styles from './Input.module.css';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  /** Visible label, always tied to the input by `htmlFor`/`id`. */
  label: string;
  hint?: string;
  /** Error text; sets `aria-invalid` and is announced. */
  error?: string;
  id?: string;
  hideLabel?: boolean;
  /** Element shown at the end of the control (for example a show-password button). */
  trailing?: React.ReactNode;
}

/** Accessible text input built on `Field`. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, required, hideLabel, trailing, className, ...rest },
  ref,
) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} hideLabel={hideLabel}>
      {control => {
        const input = (
          <input
            {...rest}
            {...control}
            ref={ref}
            className={joinClassNames(control.className, trailing ? styles.withTrailing : '', className)}
          />
        );
        if (!trailing) return input;
        return (
          <div className={styles.wrapper}>
            {input}
            <span className={styles.trailing}>{trailing}</span>
          </div>
        );
      }}
    </Field>
  );
});
