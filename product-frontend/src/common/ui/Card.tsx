import React from 'react';
import styles from './Card.module.css';

export type CardVariant = 'surface' | 'raised' | 'interactive' | 'selected';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  /** `interactive` adds hover and focus styles; give it `tabIndex` or wrap a link when it is clickable. */
  variant?: CardVariant;
  title?: React.ReactNode;
  description?: React.ReactNode;
  as?: 'div' | 'section' | 'article' | 'li';
}

/** Container surface of the design system. */
export function Card({
  variant = 'surface',
  title,
  description,
  as: Tag = 'div',
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      {...rest}
      data-variant={variant}
      className={[styles.card, styles[variant], className ?? ''].filter(Boolean).join(' ')}
    >
      {title && <h3 className={styles.title}>{title}</h3>}
      {description && <p className={styles.description}>{description}</p>}
      {children}
    </Tag>
  );
}
