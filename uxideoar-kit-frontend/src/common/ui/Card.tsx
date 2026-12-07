import React from 'react';
import styles from './Card.module.css';

export interface CardProps {
  /** Título visible en la cabecera de la tarjeta. */
  title?: string;
  /** Zona de acciones (botones) alineada a la derecha de la cabecera. */
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** Tarjeta base del panel: superficie elevada con cabecera opcional. */
export function Card({ title, actions, className, children }: CardProps) {
  return (
    <section
      className={[styles.card, className ?? ''].filter(Boolean).join(' ')}
    >
      {(title || actions) && (
        <header className={styles.header}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
      )}
      <div className={styles.body}>{children}</div>
    </section>
  );
}
