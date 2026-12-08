'use client';

import Link from 'next/link';
import { HiOutlineArrowLeft } from 'react-icons/hi2';
import { Badge, type BadgeTone, Button, EmptyState, PageHeader, Skeleton } from '@/common/ui';
import { useAiOverviewQuery } from '../hooks/useAiConnections';
import styles from '../styles/AiOverview.module.css';

const STATUS_LABEL: Record<string, string> = {
  OK: 'Funciona',
  INVALID: 'No funciona',
  UNVERIFIED: 'Sin probar',
};

const STATUS_TONE: Record<string, BadgeTone> = { OK: 'success', INVALID: 'danger', UNVERIFIED: 'warning' };

const COPY = {
  eyebrow: 'Panel root',
  title: 'Conexiones de IA',
  subtitle: 'Quién conectó qué y si funciona. Las llaves son de cada usuario y no se muestran: aquí solo se ve su estado.',
  back: 'Volver al panel',
  loadError: 'No se pudo leer el resumen:',
  empty: 'Nadie ha conectado un proveedor todavía.',
};

/**
 * Root's view of every AI connection: who connected which provider and whether
 * it works. There is no secret here on purpose — not even a fragment of the key.
 */
export default function AiOverviewPanel() {
  const overview = useAiOverviewQuery();
  const connections = overview.data?.connections ?? [];
  const byUser = new Map<string, typeof connections>();
  for (const row of connections) {
    byUser.set(row.email, [...(byUser.get(row.email) ?? []), row]);
  }

  return (
    <section className={styles.container}>
      <PageHeader
        eyebrow={COPY.eyebrow}
        title={COPY.title}
        subtitle={COPY.subtitle}
        actions={
          <Button asChild variant="ghost" iconStart={<HiOutlineArrowLeft aria-hidden />}>
            <Link href="/root">{COPY.back}</Link>
          </Button>
        }
      />

      {overview.isError && (
        <p className={styles.alert}>
          {COPY.loadError} {overview.error.message}
        </p>
      )}

      {overview.isLoading && <Skeleton variant="block" height="8rem" />}

      {!overview.isLoading && connections.length === 0 && !overview.isError && <EmptyState title={COPY.empty} />}

      {[...byUser.entries()].map(([email, rows]) => (
        <article className={styles.userBlock} key={email}>
          <h2 className={styles.userEmail}>{email}</h2>
          <ul className={styles.list}>
            {rows.map((row) => (
              <li className={styles.row} key={`${row.userId}-${row.providerId}`}>
                <span className={styles.provider}>{row.providerId}</span>
                <span className={styles.model}>{row.model}</span>
                <Badge tone={STATUS_TONE[row.status] ?? 'neutral'}>{STATUS_LABEL[row.status] ?? row.status}</Badge>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
