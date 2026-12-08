import React from 'react';

export interface LogoProps {
  /** Accessible name; omit when the logo sits next to visible brand text. */
  title?: string;
  size?: number;
  className?: string;
}

/** Product mark drawn with semantic tokens so it follows the user's palette. */
export function Logo({ title, size = 64, className }: LogoProps) {
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      {...a11y}
    >
      <rect width="64" height="64" rx="16" fill="var(--action-primary-bg)" />
      <path d="M32 16 L46 44 L18 44 Z" fill="var(--action-accent-bg)" />
      <rect x="20" y="47" width="24" height="5" rx="2.5" fill="var(--text-on-brand)" />
    </svg>
  );
}
