'use client';

import { HiOutlineExclamationTriangle } from 'react-icons/hi2';
import { Button, EmptyState } from '@/common/ui';
import styles from '@/common/styles/global-error.module.css';

const COPY = {
  title: 'Error de aplicación',
  fallback: 'La aplicación encontró un error inesperado.',
  retry: 'Reintentar',
};

/** Replaces the root layout, so it renders its own `<html>` and `<body>`. */
export default function GlobalErrorView({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es-mx">
      <body className={styles.body}>
        <main role="alert">
          <EmptyState
            icon={<HiOutlineExclamationTriangle />}
            title={COPY.title}
            description={error.message || COPY.fallback}
            action={
              <Button variant="primary" onClick={() => reset()}>
                {COPY.retry}
              </Button>
            }
          />
        </main>
      </body>
    </html>
  );
}
