'use client';

import styles from './Switch.module.css';

export interface SwitchProps {
  /** Estado del interruptor (controlado). */
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Explicación corta bajo la etiqueta. */
  description?: string;
  disabled?: boolean;
  /** Mensaje que sustituye a la descripción cuando está deshabilitado. */
  disabledReason?: string;
}

/** Interruptor accesible del panel (patrón `role="switch"` con teclado). */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  disabledReason,
}: SwitchProps) {
  return (
    <label
      className={[styles.row, disabled ? styles.disabled : '']
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type='button'
        role='switch'
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={[styles.track, checked ? styles.on : '']
          .filter(Boolean)
          .join(' ')}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.thumb} />
      </button>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {(description ?? (disabled ? disabledReason : undefined)) && (
          <span className={styles.description}>
            {disabled ? (disabledReason ?? description) : description}
          </span>
        )}
      </span>
    </label>
  );
}
