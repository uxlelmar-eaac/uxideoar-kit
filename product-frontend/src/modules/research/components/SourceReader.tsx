'use client';

import React from 'react';
import { HiArrowTopRightOnSquare, HiOutlineDocumentText } from 'react-icons/hi2';
import { Badge, Skeleton, StatusPage } from '@/common/ui';
import { useResearchSourceText } from '../hooks/useResearch';
import { SOURCE_KIND_LABEL, countLabel } from '../lib/researchLabels';
import styles from '../styles/ResearchWorkspace.module.css';

const COPY = {
  pickTitle: 'Elige una fuente',
  pickDescription: 'Toca una fuente de la lista o una cita del brief para leer su texto.',
  open: 'Abrir original',
  excluded: 'No se usa en el brief',
  empty: 'Esta fuente todavía no tiene texto.',
  loadError: 'No se pudo leer la fuente.',
};

/** The extracted text of one source, so every claim of the brief can be checked by eye. */
export function SourceReader({ researchId, sourceId }: { researchId: string; sourceId: string | null }) {
  const source = useResearchSourceText(researchId, sourceId);
  if (!sourceId) {
    return <StatusPage icon={<HiOutlineDocumentText />} title={COPY.pickTitle} description={COPY.pickDescription} />;
  }
  if (source.isLoading) return <Skeleton lines={8} />;
  if (source.isError || !source.data) return <p role="alert">{COPY.loadError}</p>;
  const { data } = source;
  const words = data.text.trim() ? data.text.trim().split(/\s+/).length : 0;
  return (
    <article className={styles.reader}>
      <header className={styles.readerHeader}>
        <h2 className={styles.readerTitle}>{data.title}</h2>
        <div className={styles.readerMeta}>
          <Badge>{SOURCE_KIND_LABEL[data.kind]}</Badge>
          <span>{countLabel(words, 'palabra', 'palabras')}</span>
          {!data.included && <Badge tone="warning">{COPY.excluded}</Badge>}
          {data.url && (
            <a href={data.url} target="_blank" rel="noopener noreferrer" className={styles.readerLink}>
              {COPY.open} <HiArrowTopRightOnSquare aria-hidden="true" />
            </a>
          )}
        </div>
      </header>
      {data.status === 'FAILED' && data.error && <p className={styles.failed}>{data.error}</p>}
      <div className={styles.readerText}>{data.text || COPY.empty}</div>
    </article>
  );
}
