'use client';

import React, { useId } from 'react';
import styles from './SegmentedControl.module.css';

export interface SegmentOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group (rendered as the fieldset legend). */
  label: string;
  hideLabel?: boolean;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  name?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

/**
 * Pick one of a few options (format, tone, duration). Built on native radios,
 * so arrow keys move the selection and the group has a single tab stop.
 */
export function SegmentedControl<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  name,
  size = 'md',
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const autoName = useId();
  const groupName = name ?? `segmented-${autoName}`;
  return (
    <fieldset className={[styles.root, className ?? ''].filter(Boolean).join(' ')} disabled={disabled}>
      <legend className={hideLabel ? styles.visuallyHidden : styles.legend}>{label}</legend>
      <div className={[styles.track, styles[size]].join(' ')}>
        {options.map(option => (
          <label key={option.value} className={styles.segment}>
            <input
              type="radio"
              className={styles.input}
              name={groupName}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span className={styles.face}>
              {option.icon && (
                <span aria-hidden="true" className={styles.icon}>
                  {option.icon}
                </span>
              )}
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
