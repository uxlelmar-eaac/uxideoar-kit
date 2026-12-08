import React from 'react';
import { Badge, type BadgeEmphasis } from './Badge';
import { isStatusInProgress, statusTone } from './status-tone';
import styles from './StatusBadge.module.css';

export interface StatusBadgeProps {
  /** Raw state from the API (`RUNNING`, `done`, `FAILED`…). */
  status: string;
  /** Visible, translated text; the color alone never tells the state. */
  label: string;
  emphasis?: BadgeEmphasis;
  className?: string;
}

/** Badge for render, stage and project states, colored with the `--status-*` tokens. */
export function StatusBadge({ status, label, emphasis = 'soft', className }: StatusBadgeProps) {
  const moving = isStatusInProgress(status);
  return (
    <Badge
      tone={statusTone(status)}
      emphasis={emphasis}
      className={className}
      data-status={status.toLowerCase()}
      icon={<span className={[styles.dot, moving ? styles.pulse : ''].filter(Boolean).join(' ')} />}
    >
      {label}
    </Badge>
  );
}
