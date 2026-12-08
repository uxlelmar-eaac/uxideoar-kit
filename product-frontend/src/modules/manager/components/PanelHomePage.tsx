'use client';

import styles from '@/modules/manager/styles/AdminTabs.module.css';

export interface PanelHomePageProps {
  /** Encabezado de la página. */
  title: string;
  /** Párrafo introductorio bajo el encabezado. */
  description: string;
}

/**
 * Portada de un panel.
 *
 * Antes había un `AdminHomePage` y un `ManagerHomePage` idénticos salvo en dos
 * cadenas de texto; ahora esas cadenas son props.
 */
export default function PanelHomePage({ title, description }: PanelHomePageProps) {
  return (
    <div className={styles.pageContainer}>
      <h1 className={styles.pageTitle}>{title}</h1>
      <p className={styles.pageIntro}>{description}</p>
    </div>
  );
}
