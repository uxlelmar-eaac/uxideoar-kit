'use client';

import { Button, EmptyState, PageHeader, Skeleton } from '@/common/ui';
import Link from 'next/link';
import { HiOutlineArrowLeft, HiOutlineArrowPath, HiOutlineUsers } from 'react-icons/hi2';
import { useRootDashboard } from '../../hooks/useRootDashboard';
import styles from '../../styles/StatsPage.module.css';
import { StatsCard } from '../ui/StatsCard';

const COPY = {
  eyebrow: 'Panel root',
  title: 'Estadísticas de la plataforma',
  subtitle: 'Resumen de usuarios registrados',
  back: 'Volver al dashboard',
  refresh: 'Actualizar',
  loading: 'Cargando estadísticas',
  errorTitle: 'No se pudieron cargar las estadísticas',
  errorDescription: 'Intenta de nuevo en unos segundos.',
  retry: 'Reintentar',
  users: 'Usuarios',
  usersHint: 'Cuentas registradas, sin contar las eliminadas.',
};

export function StatsPageContainer() {
  const { stats, loading, error, refetch } = useRootDashboard();

  const header = (
    <PageHeader
      eyebrow={COPY.eyebrow}
      title={COPY.title}
      subtitle={COPY.subtitle}
      actions={
        <>
          <Button asChild variant="ghost" iconStart={<HiOutlineArrowLeft aria-hidden />}>
            <Link href="/root">{COPY.back}</Link>
          </Button>
          <Button variant="secondary" iconStart={<HiOutlineArrowPath aria-hidden />} onClick={refetch} loading={loading}>
            {COPY.refresh}
          </Button>
        </>
      }
    />
  );

  return (
    <div className={styles.container}>
      {header}
      {loading && !stats ? (
        <section className={styles.cardsGrid} aria-busy="true" aria-label={COPY.loading}>
          <Skeleton variant="block" height="7rem" />
        </section>
      ) : error || !stats ? (
        <EmptyState
          title={COPY.errorTitle}
          description={COPY.errorDescription}
          action={
            <Button variant="secondary" onClick={refetch}>
              {COPY.retry}
            </Button>
          }
        />
      ) : (
        <section className={styles.cardsGrid}>
          <StatsCard label={COPY.users} value={stats.users} icon={<HiOutlineUsers />} hint={COPY.usersHint} />
        </section>
      )}
    </div>
  );
}
