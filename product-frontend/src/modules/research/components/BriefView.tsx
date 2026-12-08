'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { HiOutlineLightBulb, HiOutlineSparkles } from 'react-icons/hi2';
import { Banner, Button, StatusPage, Textarea } from '@/common/ui';
import type { ResearchBrief, ResearchDetail, ResearchPatch } from '../api/research.api';
import { BRIEF_ENGINE_NOTE } from '../lib/researchLabels';
import styles from '../styles/ResearchWorkspace.module.css';
import { AnglePicker } from './AnglePicker';
import { FactsList } from './FactsList';

const COPY = {
  noBriefTitle: 'Todavía no hay brief',
  noBriefWithSources: 'Pulsa Investigar: el taller lee tus fuentes y arma un brief con citas.',
  noBriefWithoutSources: 'Pulsa Investigar y el taller buscará fuentes en la web por ti, o agrega las tuyas a la izquierda.',
  run: 'Investigar',
  connectModel: 'Conectar modelo',
  summary: 'Resumen',
  risks: 'Riesgos y huecos',
  risksHint: 'Uno por línea; se guardan al salir del campo',
  linked: (titles: string) =>
    `Alimenta a ${titles}. Tus cambios en el enfoque o los hechos no les llegan solos: actualízalos al terminar.`,
  sync: 'Actualizar videos',
};

const AI_SETTINGS_HREF = '/app/ai';

export interface BriefViewProps {
  research: ResearchDetail;
  running: boolean;
  onRun: () => void;
  onSave: (patch: ResearchPatch) => void;
  onCite: (sourceId: string) => void;
  onFactCheck?: () => void;
  checking?: boolean;
  /** Rewrites the brief into every linked video, so edits reach their scripts. */
  onSyncProjects?: () => void;
  syncing?: boolean;
}

/** The structured brief: summary, the angle that goes to the script, cited facts and risks — all editable. */
export function BriefView({
  research,
  running,
  onRun,
  onSave,
  onCite,
  onFactCheck,
  checking,
  onSyncProjects,
  syncing = false,
}: BriefViewProps) {
  const brief = research.brief;
  const [summary, setSummary] = useState(brief?.summary ?? '');
  const [risks, setRisks] = useState(brief?.risks.join('\n') ?? '');

  useEffect(() => {
    setSummary(brief?.summary ?? '');
    setRisks(brief?.risks.join('\n') ?? '');
  }, [brief]);

  if (!brief) {
    if (running) return null;
    return (
      <StatusPage
        icon={<HiOutlineLightBulb />}
        title={COPY.noBriefTitle}
        description={research.sources.length ? COPY.noBriefWithSources : COPY.noBriefWithoutSources}
      >
        <Button onClick={onRun} loading={running} iconStart={<HiOutlineSparkles />}>
          {COPY.run}
        </Button>
      </StatusPage>
    );
  }

  const saveBrief = (next: Partial<ResearchBrief>) => onSave({ brief: { ...brief, ...next } });
  const commitSummary = () => {
    if (summary.trim() !== brief.summary) saveBrief({ summary: summary.trim() });
  };
  const commitRisks = () => {
    const next = risks.split('\n').map((line) => line.trim()).filter(Boolean);
    if (next.join('\n') !== brief.risks.join('\n')) saveBrief({ risks: next });
  };
  return (
    <div className={styles.brief}>
      <Banner
        tone={brief.engine === 'extractive' ? 'warning' : 'info'}
        action={
          brief.engine === 'extractive' ? (
            <Button asChild size="sm" variant="secondary">
              <Link href={AI_SETTINGS_HREF}>{COPY.connectModel}</Link>
            </Button>
          ) : undefined
        }
      >
        {BRIEF_ENGINE_NOTE[brief.engine]}
      </Banner>

      {research.projects.length > 0 && onSyncProjects && (
        <Banner
          action={
            <Button size="sm" variant="secondary" loading={syncing} onClick={onSyncProjects}>
              {COPY.sync}
            </Button>
          }
        >
          {COPY.linked(research.projects.map((project) => `«${project.title}»`).join(', '))}
        </Banner>
      )}

      <Textarea
        label={COPY.summary}
        className={styles.editable}
        autoGrow
        rows={3}
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        onBlur={commitSummary}
      />

      {brief.angles.length > 0 && (
        <AnglePicker
          angles={brief.angles}
          chosenAngleId={research.chosenAngleId}
          onChoose={(chosenAngleId) => onSave({ chosenAngleId })}
        />
      )}

      <FactsList
        facts={brief.facts}
        sources={research.sources}
        onChange={(facts) => saveBrief({ facts })}
        onCite={onCite}
        onFactCheck={onFactCheck}
        checking={checking}
      />

      <Textarea
        label={COPY.risks}
        hint={COPY.risksHint}
        className={styles.editable}
        autoGrow
        rows={2}
        value={risks}
        onChange={(event) => setRisks(event.target.value)}
        onBlur={commitRisks}
      />
    </div>
  );
}
