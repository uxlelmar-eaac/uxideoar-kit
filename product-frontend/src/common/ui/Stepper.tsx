import React from 'react';
import styles from './Stepper.module.css';

export type StepState = 'done' | 'current' | 'upcoming' | 'error';

export interface StepItem {
  id: string;
  label: string;
  description?: React.ReactNode;
  state: StepState;
}

export interface StepperProps {
  /** Accessible name of the list (for example "Etapas del video"). */
  label: string;
  steps: readonly StepItem[];
  /** Visually hidden text per state, so the state is not conveyed by color alone. */
  stateLabels?: Partial<Record<StepState, string>>;
  className?: string;
}

const DEFAULT_STATE_LABELS: Record<StepState, string> = {
  done: 'completada',
  current: 'en curso',
  upcoming: 'pendiente',
  error: 'con error',
};

/** Ordered stages: horizontal on wide screens, vertical on narrow ones. */
export function Stepper({ label, steps, stateLabels, className }: StepperProps) {
  const labels = { ...DEFAULT_STATE_LABELS, ...stateLabels };
  return (
    <ol aria-label={label} className={[styles.root, className ?? ''].filter(Boolean).join(' ')}>
      {steps.map((step, index) => (
        <li
          key={step.id}
          className={styles.step}
          data-state={step.state}
          aria-current={step.state === 'current' ? 'step' : undefined}
        >
          <span className={styles.marker} aria-hidden="true">
            {step.state === 'done' ? '✓' : step.state === 'error' ? '!' : index + 1}
          </span>
          <span className={styles.text}>
            <span className={styles.label}>
              {step.label}
              <span className={styles.visuallyHidden}>, {labels[step.state]}</span>
            </span>
            {step.description && <span className={styles.description}>{step.description}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
