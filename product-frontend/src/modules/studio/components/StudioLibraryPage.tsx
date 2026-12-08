'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { HiArrowRight, HiOutlineFilm, HiPlus } from 'react-icons/hi2';
import { Button, EmptyState, PageHeader, Skeleton } from '@/common/ui';
import type { Asset } from '@/modules/assets/api/assets.api';
import { useStudioAssets, useStudioLibrary } from '../hooks/useStudioLibrary';
import { getStudioLibraryRoute, type StudioLibraryEntry } from '../lib/studioLibrary';
import type { StudioSectionId } from '../lib/studioSections';
import styles from '../styles/StudioLibrary.module.css';
import { StudioAudioList, StudioLibraryPreview } from './StudioLibraryPreview';

const SKELETON_CARDS = 6;
const NEW_VIDEO_HREF = '/app/studio/nuevo';

const COPY = {
  eyebrow: 'Estudio',
  newVideo: 'Nuevo video',
  ready: 'Listos',
  pending: 'Pendientes en tus proyectos',
  audios: 'Tus audios',
  noAudios: 'Todavía no hay audios: sube o genera una voz desde la etapa Voz y música de un proyecto.',
  noneReady: 'Ningún proyecto tiene esta sección lista todavía.',
  open: 'Abrir en el proyecto',
  resume: 'Continuar',
  loadError: 'No se pudo leer tus proyectos:',
  emptyTitle: 'Todavía no hay proyectos',
  emptyDescription: 'Crea tu primer video y su contenido aparecerá en cada sección.',
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

function ReadyCard({
  entry,
  sectionId,
  imageById,
}: {
  entry: StudioLibraryEntry;
  sectionId: StudioSectionId;
  imageById: Map<number, Asset>;
}) {
  return (
    <li className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.cardTitle}>{entry.project.title}</span>
        <span className={styles.meta}>{formatDate(entry.project.updatedAt)}</span>
      </div>
      <StudioLibraryPreview sectionId={sectionId} entry={entry} imageById={imageById} />
      <Link className={styles.openLink} href={entry.href}>
        {COPY.open} <HiArrowRight aria-hidden />
      </Link>
    </li>
  );
}

/** One studio section (research, script, voice and music, scenes or videos) across all projects. */
export default function StudioLibraryPage({ sectionId }: { sectionId: StudioSectionId }) {
  const route = getStudioLibraryRoute(sectionId);
  const library = useStudioLibrary(sectionId);
  const needsAssets = sectionId === 'sound' || sectionId === 'scenes';
  const assets = useStudioAssets(needsAssets);

  const entries = library.data ?? [];
  const ready = entries.filter((entry) => entry.isReady);
  const pending = entries.filter((entry) => !entry.isReady);
  const audios = (assets.data ?? []).filter((asset) => asset.kind === 'AUDIO');
  const imageById = useMemo(
    () => new Map((assets.data ?? []).map((asset) => [asset.id, asset])),
    [assets.data],
  );
  const loading = library.isLoading;
  const hasNoProjects = !loading && !library.isError && entries.length === 0;

  return (
    <section className={styles.container}>
      <PageHeader
        eyebrow={COPY.eyebrow}
        title={route.label}
        subtitle={route.subtitle}
        actions={
          <Button asChild variant="accent" iconStart={<HiPlus aria-hidden />}>
            <Link href={NEW_VIDEO_HREF}>{COPY.newVideo}</Link>
          </Button>
        }
      />

      {library.isError && (
        <p className={styles.alert} role="alert">
          {COPY.loadError} {library.error.message}
        </p>
      )}

      {sectionId === 'sound' && (
        <section aria-labelledby="studio-library-audios">
          <h2 id="studio-library-audios" className={styles.sectionTitle}>{COPY.audios}</h2>
          {audios.length > 0 ? (
            <StudioAudioList audios={audios} />
          ) : (
            !assets.isLoading && <p className={styles.note}>{COPY.noAudios}</p>
          )}
        </section>
      )}

      {hasNoProjects ? (
        <EmptyState
          icon={<HiOutlineFilm />}
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          action={
            <Button asChild variant="accent" iconStart={<HiPlus aria-hidden />}>
              <Link href={NEW_VIDEO_HREF}>{COPY.newVideo}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <section aria-labelledby="studio-library-ready">
            <h2 id="studio-library-ready" className={styles.sectionTitle}>{COPY.ready}</h2>
            {!loading && ready.length === 0 && <p className={styles.note}>{COPY.noneReady}</p>}
            <ul className={styles.grid} aria-busy={loading}>
              {loading
                ? Array.from({ length: SKELETON_CARDS }, (_, index) => (
                    <li key={index}>
                      <Skeleton variant="block" height="12rem" />
                    </li>
                  ))
                : ready.map((entry) => (
                    <ReadyCard key={entry.project.id} entry={entry} sectionId={sectionId} imageById={imageById} />
                  ))}
            </ul>
          </section>

          {pending.length > 0 && (
            <section aria-labelledby="studio-library-pending">
              <h2 id="studio-library-pending" className={styles.sectionTitle}>{COPY.pending}</h2>
              <ul className={styles.pendingList}>
                {pending.map((entry) => (
                  <li key={entry.project.id} className={styles.pendingItem}>
                    <span className={styles.cardTitle}>{entry.project.title}</span>
                    <Link className={styles.openLink} href={entry.href}>
                      {COPY.resume} <HiArrowRight aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
