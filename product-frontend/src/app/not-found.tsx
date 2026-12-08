import Link from 'next/link';
import { HiOutlineMapPin } from 'react-icons/hi2';
import { Button, EmptyState } from '@/common/ui';
import styles from '@/common/styles/not-found.module.css';

const COPY = {
  title: 'Página no encontrada',
  description: 'La página que buscas no existe o cambió de lugar.',
  home: 'Volver al inicio',
};

export default function NotFound() {
  return (
    <main className={styles.wrapper}>
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      <EmptyState
        headingLevel={2}
        icon={<HiOutlineMapPin />}
        title={COPY.title}
        description={COPY.description}
        action={
          <Button asChild variant="primary">
            <Link href="/">{COPY.home}</Link>
          </Button>
        }
      />
    </main>
  );
}
