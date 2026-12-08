'use client';

import React from 'react';
import {
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineExclamationTriangle,
  HiOutlineInformationCircle,
  HiOutlineSparkles,
} from 'react-icons/hi2';
import { Badge, Button, StatusPage } from '@/common/ui';
import type { ReviewSeverity, ScriptBlock, ScriptDetail } from '../api/scripts.api';
import { BLOCK_KIND_LABEL, formatSeconds } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const COPY = {
  title: 'Revisión del guion',
  description: 'Duración, frases largas, muletillas y datos sin respaldo. Se actualiza con cada cambio guardado.',
  stats: (seconds: number, target: number, words: number) =>
    `${formatSeconds(seconds)} de ${formatSeconds(target)} · ${words} palabras`,
  clean: 'Sin problemas',
  cleanDescription: 'La revisión local no encontró nada que corregir.',
  aiTitle: 'Notas de tu modelo',
  aiDescription: 'Lógica, claridad al oído, fuerza del gancho y afirmaciones que no salen de los hechos.',
  aiRun: 'Revisar con IA',
  aiRerun: 'Volver a revisar',
  aiRunning: 'Revisando…',
  aiEmpty: 'Tu modelo no encontró nada que señalar.',
  aiWhen: (iso: string) =>
    `Revisado el ${new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))}`,
  fix: 'Arreglar con IA',
  fixing: 'Arreglando…',
  fixed: (count: number) =>
    `Arreglé ${count} ${count === 1 ? 'bloque' : 'bloques'}. Míralos en el Editor o deshazlo desde Versiones.`,
  goTo: 'Ir al bloque',
  general: 'Todo el guion',
  empty: 'Escribe el guion para revisarlo.',
};

const SEVERITY: Record<ReviewSeverity, { label: string; tone: 'danger' | 'warning' | 'neutral'; icon: React.ReactNode }> = {
  error: { label: 'Corregir', tone: 'danger', icon: <HiOutlineExclamationCircle /> },
  warning: { label: 'Revisar', tone: 'warning', icon: <HiOutlineExclamationTriangle /> },
  info: { label: 'Sugerencia', tone: 'neutral', icon: <HiOutlineInformationCircle /> },
};

const ORDER: ReviewSeverity[] = ['error', 'warning', 'info'];

const blockName = (blocks: ScriptBlock[], blockId: string | null): string => {
  if (!blockId) return COPY.general;
  const index = blocks.findIndex((block) => block.id === blockId);
  return index < 0 ? COPY.general : `${index + 1}. ${BLOCK_KIND_LABEL[blocks[index].kind]}`;
};

/** «Arreglar con IA»: rewrites the flagged blocks; `changedCount` is set after the last fix. */
export interface ScriptAiFixState {
  run: () => void;
  pending: boolean;
  error: string | null;
  changedCount: number | null;
}

/** «Revisión»: local checks grouped by severity, plus notes from the user's model on demand. */
export function ScriptReviewView({
  script,
  onGoToBlock,
  onAiReview,
  aiReviewing,
  aiError,
  aiFix,
}: {
  script: ScriptDetail;
  onGoToBlock: (blockId: string) => void;
  onAiReview: () => void;
  aiReviewing: boolean;
  aiError: string | null;
  aiFix?: ScriptAiFixState;
}) {
  const { review, blocks } = script;
  const issues = [...review.issues].sort((left, right) => ORDER.indexOf(left.severity) - ORDER.indexOf(right.severity));
  const hasText = review.wordCount > 0;
  // Same rule as the server: model notes or warnings that live in one block.
  const hasFixableNotes =
    (script.aiNotes?.notes.length ?? 0) > 0 ||
    review.issues.some((issue) => issue.severity !== 'info' && issue.kind !== 'ai_note' && issue.blockId);

  return (
    <div className={styles.stack}>
      <header className={styles.stack}>
        <h2 className={styles.sectionTitle}>{COPY.title}</h2>
        <p className={styles.hint}>{COPY.description}</p>
        {hasText && (
          <p className={styles.muted}>{COPY.stats(review.estimatedSeconds, review.targetSeconds, review.wordCount)}</p>
        )}
      </header>

      {!hasText && <p className={styles.hint}>{COPY.empty}</p>}
      {hasText && issues.length === 0 && (
        <StatusPage compact icon={<HiOutlineCheckCircle />} title={COPY.clean} description={COPY.cleanDescription} />
      )}
      {issues.length > 0 && (
        <ul className={styles.issueList}>
          {issues.map((issue) => {
            const severity = SEVERITY[issue.severity];
            return (
              <li key={issue.id} className={styles.issueRow}>
                <Badge tone={severity.tone} icon={severity.icon}>
                  {severity.label}
                </Badge>
                <div className={styles.issueBody}>
                  <span className={styles.muted}>{blockName(blocks, issue.blockId)}</span>
                  <span>{issue.message}</span>
                  {issue.excerpt && <p className={styles.issueExcerpt}>«{issue.excerpt}»</p>}
                </div>
                {issue.blockId && (
                  <Button size="sm" variant="ghost" onClick={() => onGoToBlock(issue.blockId!)}>
                    {COPY.goTo}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <section className={styles.copyBox}>
        <div className={styles.row}>
          <div className={styles.spacer}>
            <h3 className={styles.sectionTitle}>{COPY.aiTitle}</h3>
            <p className={styles.muted}>{COPY.aiDescription}</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            iconStart={<HiOutlineSparkles />}
            loading={aiReviewing}
            loadingLabel={COPY.aiRunning}
            disabled={!hasText}
            onClick={onAiReview}
          >
            {script.aiNotes ? COPY.aiRerun : COPY.aiRun}
          </Button>
          {aiFix && hasFixableNotes && (
            <Button
              size="sm"
              iconStart={<HiOutlineSparkles />}
              loading={aiFix.pending}
              loadingLabel={COPY.fixing}
              disabled={aiReviewing}
              onClick={aiFix.run}
            >
              {COPY.fix}
            </Button>
          )}
        </div>
        {aiFix?.error && (
          <p role="alert" className={styles.error}>
            {aiFix.error}
          </p>
        )}
        {aiFix?.changedCount != null && !aiFix.pending && !script.aiNotes && (
          <p role="status" className={styles.hint}>
            {COPY.fixed(aiFix.changedCount)}
          </p>
        )}
        {aiError && (
          <p role="alert" className={styles.error}>
            {aiError}
          </p>
        )}
        {script.aiNotes && (
          <>
            <p className={styles.muted}>{COPY.aiWhen(script.aiNotes.generatedAt)}</p>
            {script.aiNotes.notes.length === 0 ? (
              <p className={styles.hint}>{COPY.aiEmpty}</p>
            ) : (
              <ul className={styles.issueList}>
                {script.aiNotes.notes.map((note, index) => (
                  <li key={`${note.blockId ?? 'all'}-${index}`} className={styles.issueRow}>
                    <div className={styles.issueBody}>
                      <span className={styles.muted}>{blockName(blocks, note.blockId)}</span>
                      <span>{note.note}</span>
                    </div>
                    {note.blockId && (
                      <Button size="sm" variant="ghost" onClick={() => onGoToBlock(note.blockId!)}>
                        {COPY.goTo}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
