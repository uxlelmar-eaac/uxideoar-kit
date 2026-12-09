import type { Metadata } from 'next';
import Link from 'next/link';
import { QueryProvider } from '@/common/providers/QueryProvider';
import { Tabs, type TabItem } from '@/common/ui';
import styles from './layout.module.css';
import './globals.css';

/** Panel del Kit = solo configuración local (la app vive en :3080/app). */
const NAV_ITEMS: readonly TabItem[] = [
  { href: '/?stay=1', label: 'Stack' },
  { href: '/cloud', label: 'Nube' },
  { href: '/doctor', label: 'Diagnóstico' },
  { href: '/profiles', label: 'Perfiles' },
  { href: '/logs', label: 'Registros' },
  { href: '/backups', label: 'Respaldos' },
  { href: '/settings', label: 'Ajustes' },
];

export const metadata: Metadata = {
  title: 'Configuración local · Uxideoar Kit',
  description:
    'Configuración local de tu instalación de Uxideoar en este equipo.',
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang='es'>
      <body>
        <QueryProvider>
          <div className={styles.shell}>
            <header className={styles.header}>
              <Link href='/?stay=1' className={styles.brand}>
                Uxideoar{' '}
                <span className={styles.brandAccent}>Configuración local</span>
              </Link>
              <Tabs items={NAV_ITEMS} />
            </header>
            <main className={styles.main}>{children}</main>
            <footer className={styles.footer}>
              Configuración local · el tráfico queda en este equipo (127.0.0.1)
            </footer>
          </div>
        </QueryProvider>
      </body>
    </html>
  );
}
