import React from 'react';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'brand' | 'accent' | 'info' | 'success' | 'warning' | 'danger';
export type BadgeEmphasis = 'soft' | 'solid' | 'outline';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** `soft` for lists, `solid` to stand out, `outline` for secondary labels such as roles. */
  emphasis?: BadgeEmphasis;
  icon?: React.ReactNode;
}

/**
 * Short label. Color never carries the meaning alone: the text always says
 * what the badge represents (WCAG 1.4.1).
 */
export function Badge({ tone = 'neutral', emphasis = 'soft', icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      {...rest}
      data-tone={tone}
      data-emphasis={emphasis}
      className={[styles.badge, className ?? ''].filter(Boolean).join(' ')}
    >
      {icon && (
        <span aria-hidden="true" className={styles.icon}>
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
