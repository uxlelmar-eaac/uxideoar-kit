import type { Metadata } from 'next';
import Link from 'next/link';
import { QueryProvider } from '@/common/providers/QueryProvider';
import { Tabs, type TabItem } from '@/common/ui';
import styles from './layout.module.css';
import './globals.css';

const NAV_ITEMS: readonly TabItem[] = [
  { href: '/', label: 'Inicio' },
  { href: '/doctor', label: 'Diagnóstico' },
  { href: '/profiles', label: 'Perfiles' },
  { href: '/logs', label: 'Registros' },
  { href: '/backups', label: 'Respaldos' },
  { href: '/settings', label: 'Configuración' },
];

export const metadata: Metadata = {
  title: 'Panel de Uxideoar Kit',
  description: 'Control local de tu instalación de Uxideoar.',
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
              <Link href='/' className={styles.brand}>
                Uxideoar <span className={styles.brandAccent}>Kit</span>
              </Link>
              <Tabs items={NAV_ITEMS} />
            </header>
            <main className={styles.main}>{children}</main>
            <footer className={styles.footer}>
              Panel local · todo el tráfico queda en este equipo (127.0.0.1)
            </footer>
          </div>
        </QueryProvider>
      </body>
    </html>
  );
}
