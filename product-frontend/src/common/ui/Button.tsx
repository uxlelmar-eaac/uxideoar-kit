'use client';

import React from 'react';
import { Spinner } from './Spinner';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows the spinner and disables the button. */
  loading?: boolean;
  /** Text announced while loading. */
  loadingLabel?: string;
  fullWidth?: boolean;
  iconStart?: React.ReactNode;
  iconEnd?: React.ReactNode;
  /** Styles the single child element (for example a Next `<Link>`) instead of rendering a `<button>`. */
  asChild?: boolean;
}

export function buttonClassName({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: Pick<ButtonProps, 'variant' | 'size' | 'fullWidth' | 'className'>): string {
  return [styles.button, styles[variant], styles[size], fullWidth ? styles.fullWidth : '', className ?? '']
    .filter(Boolean)
    .join(' ');
}

/**
 * The design system button: 44 px touch target, visible focus ring and
 * `type="button"` by default so it never submits a form by accident.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingLabel = 'Procesando…',
    fullWidth = false,
    iconStart,
    iconEnd,
    asChild = false,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  const classes = buttonClassName({ variant, size, fullWidth, className });

  if (asChild && React.isValidElement<{ className?: string; children?: React.ReactNode }>(children)) {
    return React.cloneElement(children, {
      className: [classes, children.props.className ?? ''].filter(Boolean).join(' '),
      children: (
        <>
          {iconStart}
          {children.props.children}
          {iconEnd}
        </>
      ),
    });
  }

  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <Spinner size="sm" /> : iconStart}
      {loading ? loadingLabel : children}
      {!loading && iconEnd}
    </button>
  );
});
