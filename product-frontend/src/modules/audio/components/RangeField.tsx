'use client';

import { useId } from 'react';
import styles from '../styles/AudioWorkspace.module.css';

export interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** How the current value reads next to the label, e.g. `1.1×` or `-20 dB`. */
  format?: (value: number) => string;
  hint?: string;
  disabled?: boolean;
}

/** Native range input with its label and current value; the kit has no slider. */
export function RangeField({ label, value, min, max, step, onChange, format, hint, disabled }: RangeFieldProps) {
  const id = useId();
  const shown = format ? format(value) : String(value);
  return (
    <div className={styles.range}>
      <label className={styles.rangeHead} htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id} className={styles.rangeValue}>
          {shown}
        </output>
      </label>
      <input
        id={id}
        type="range"
        className={styles.rangeInput}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint && <p className={styles.muted}>{hint}</p>}
    </div>
  );
}

export const formatPercent = (value: number) => `${Math.round(value * 100)} %`;
export const formatSpeed = (value: number) => `${value.toFixed(2)}×`;
export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
