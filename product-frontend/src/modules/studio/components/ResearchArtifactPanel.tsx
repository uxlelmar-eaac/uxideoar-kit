'use client';

import { Button } from '@/common/ui';
import { useState } from 'react';
import type { StagesProgress } from '../api/styles.api';
import { useProjectArtifact } from '../hooks/useProjectArtifact';
import styles from '../styles/StudioStages.module.css';

const RESEARCH_KEYS = ['research.md', 'brief.md'] as const;

function resolveResearchKey(
  progress: StagesProgress | null,
): (typeof RESEARCH_KEYS)[number] | null {
  if (!progress?.stages?.length) return null;
  for (const key of RESEARCH_KEYS) {
    const stage = progress.stages.find(item => item.readyKey === key);
    if (stage?.done) return key;
  }
  return null;
}

/** Collapsible preview of research.md / brief.md after the idea stage is done. */
export default function ResearchArtifactPanel({
  projectId,
  progress,
}: {
  projectId: string | null;
  progress: StagesProgress | null;
}) {
  const [open, setOpen] = useState(true);
  const readyKey = resolveResearchKey(progress);
  const artifact = useProjectArtifact(projectId, readyKey);

  if (!projectId || !readyKey || artifact.data === null) return null;

  return (
    <section aria-label="Fuentes investigadas" className={styles.researchPanel}>
      <div className={styles.etapaPhaseHead}>
        <p className={styles.stripTitle}>{'Fuentes'}</p>
        <Button
          variant="secondary"

          onClick={() => setOpen(value => !value)}
        >
          {open ? 'Ocultar' : 'Mostrar'}
        </Button>
      </div>
      {artifact.isLoading && (
        <p className={styles.hint} role="status">
          {'Cargando fuentes…'}
        </p>
      )}
      {artifact.isError && (
        <p className={styles.alert} role="alert">
          {artifact.error instanceof Error
            ? artifact.error.message
            : 'No se pudieron cargar las fuentes.'}
        </p>
      )}
      {open && artifact.data?.textContent && (
        <pre className={styles.researchPanelBody}>{artifact.data.textContent}</pre>
      )}
    </section>
  );
}
