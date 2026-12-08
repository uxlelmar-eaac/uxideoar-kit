import Link from 'next/link';
import { HiOutlineLockClosed } from 'react-icons/hi2';
import { getPageMetadata } from '@/common/meta/const/get-metadata';
import { Button, EmptyState } from '@/common/ui';
import styles from '@/common/styles/unauthorized.module.css';

const COPY = {
  title: 'Acceso no autorizado',
  description: 'Tu cuenta no tiene permiso para ver esta sección. Si crees que es un error, pídele acceso a root.',
  login: 'Volver al inicio de sesión',
  home: 'Ir al inicio',
};

export const metadata = getPageMetadata({
  title: COPY.title,
  description: 'No tienes permisos para ver esta sección.',
});

export default function UnauthorizedRoute() {
  return (
    <main className={styles.container}>
      <EmptyState
        headingLevel={2}
        icon={<HiOutlineLockClosed />}
        title={COPY.title}
        description={COPY.description}
        action={
          <div className={styles.actions}>
            <Button asChild variant="primary">
              <Link href="/login">{COPY.login}</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/">{COPY.home}</Link>
            </Button>
          </div>
        }
      />
    </main>
  );
}
