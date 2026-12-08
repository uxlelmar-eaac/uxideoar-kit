'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Tabs.module.css';

export interface TabItem {
  readonly href: string;
  readonly label: string;
}

/** Pestañas de navegación del panel (rutas raíz). */
export function Tabs({ items }: { items: readonly TabItem[] }) {
  const pathname = usePathname();
  return (
    <nav className={styles.tabs} aria-label='Secciones del panel'>
      {items.map(item => {
        const pathOnly = item.href.split('?')[0] || '/';
        const active = pathname === pathOnly;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={[styles.tab, active ? styles.active : '']
              .filter(Boolean)
              .join(' ')}
            aria-current={active ? 'page' : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
