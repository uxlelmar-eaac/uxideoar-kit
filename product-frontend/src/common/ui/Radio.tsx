'use client';

import React from 'react';
import styles from './Radio.module.css';

export interface RadioProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  description?: React.ReactNode;
}

/** Native radio button; group several with the same `name` inside a `<fieldset>`. */
export const Radio = React.forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { label, description, className, ...rest },
  ref,
) {
  return (
    <label className={[styles.root, className ?? ''].filter(Boolean).join(' ')}>
      <input {...rest} ref={ref} type="radio" className={styles.input} />
      <span className={styles.circle} aria-hidden="true" />
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
    </label>
  );
});
