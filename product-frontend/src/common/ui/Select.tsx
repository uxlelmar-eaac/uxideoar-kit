'use client';

import React from 'react';
import { Field, joinClassNames } from './Field';
import styles from './Select.module.css';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'children'> {
  label: string;
  options: readonly SelectOption[];
  hint?: string;
  error?: string;
  id?: string;
  hideLabel?: boolean;
  /** Adds a first empty option with this text. */
  placeholder?: string;
}

/** Native select built on `Field`, so it keeps the platform picker on mobile. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, hint, error, id, required, hideLabel, placeholder, className, ...rest },
  ref,
) {
  return (
    <Field label={label} hint={hint} error={error} required={required} id={id} hideLabel={hideLabel}>
      {control => (
        <select {...rest} {...control} ref={ref} className={joinClassNames(control.className, styles.select, className)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map(option => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
});
