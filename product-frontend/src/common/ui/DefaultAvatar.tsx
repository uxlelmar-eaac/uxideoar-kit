import React from 'react';

export interface DefaultAvatarProps {
  size?: number;
  className?: string;
}

/** Placeholder avatar drawn with semantic tokens; decorative, so hidden from assistive tech. */
export function DefaultAvatar({ size = 48, className }: DefaultAvatarProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 96 96"
      width={size}
      height={size}
      className={className}
      aria-hidden
    >
      <circle cx="48" cy="48" r="48" fill="var(--action-primary-bg)" />
      <circle cx="48" cy="38" r="16" fill="var(--text-on-brand)" />
      <path d="M16 88a32 32 0 0 1 64 0z" fill="var(--text-on-brand)" />
    </svg>
  );
}
