'use client';

import { HiOutlineExclamationTriangle } from 'react-icons/hi2';
import { Button, EmptyState } from '@/common/ui';
import { useEffect } from 'react';
import styles from '@/common/styles/route-error.module.css';

const COPY = {
  title: 'Algo salió mal',
  fallback: 'Error inesperado en esta sección.',
  retry: 'Reintentar',
};

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[RouteError]', error);
  }, [error]);

  return (
    <div className={styles.root} role="alert">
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
    </div>
  );
}
