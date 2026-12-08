'use client';

import React from 'react';
import styles from './IconButton.module.css';

export type IconButtonVariant = 'ghost' | 'secondary' | 'primary' | 'danger';

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> {
  /** Required: an icon alone has no accessible name. */
  'aria-label': string;
  icon: React.ReactNode;
  variant?: IconButtonVariant;
  size?: 'sm' | 'md';
}

/** Square icon-only button; `md` is the 44 px touch target. */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, variant = 'ghost', size = 'md', className, type = 'button', title, ...rest },
  ref,
) {
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      title={title ?? rest['aria-label']}
      className={[styles.iconButton, styles[variant], styles[size], className ?? ''].filter(Boolean).join(' ')}
    >
      <span aria-hidden="true" className={styles.icon}>
        {icon}
      </span>
    </button>
  );
});
