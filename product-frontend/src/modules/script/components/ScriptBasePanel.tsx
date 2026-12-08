'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { HiArrowTopRightOnSquare } from 'react-icons/hi2';
import { Badge, Button, Checkbox, Input, Radio, Select } from '@/common/ui';
import type { ResearchDetail } from '@/modules/research/api/research.api';
import { useResearchList } from '@/modules/research/hooks/useResearch';
import { VERDICT_LABEL } from '@/modules/research/lib/researchLabels';
import type { ScriptDraftTone } from '@/modules/studio/api/render-jobs.api';
import { VIDEO_STYLES } from '@/modules/studio/lib/videoStyles';
import type { ScriptDetail, ScriptPatch } from '../api/scripts.api';
import { DURATION_OPTIONS, TONE_OPTIONS, factLabel } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const NONE = '';
const RESEARCH_HREF = '/app/studio/investigacion';

const COPY = {
  title: 'Título',
  research: 'Investigación',
  noResearch: 'Sin investigación',
  openResearch: 'Abrir en el taller de investigación',
  noBrief: 'Esta investigación aún no tiene brief: investígala para usar su ángulo y sus hechos.',
  angle: 'Ángulo',
  noAngle: 'Sin ángulo fijo',
  facts: 'Hechos que puede usar',
  factsHint: 'El guion solo afirma estos hechos y cita cuál usa cada bloque.',
  all: 'Todos',
  none: 'Ninguno',
  noFacts: 'El brief no tiene hechos.',
  tone: 'Tono',
  duration: 'Duración objetivo',
  style: 'Estilo',
  noStyle: 'Sin estilo',
};

export interface ScriptBasePanelProps {
  script: ScriptDetail;
  research: ResearchDetail | undefined;
  onPatch: (patch: ScriptPatch) => void;
  disabled?: boolean;
}

/** Sidebar: what the script is built from (research, angle, facts) and how it should sound. */
export function ScriptBasePanel({ script, research, onPatch, disabled = false }: ScriptBasePanelProps) {
  const researchList = useResearchList();
  const [title, setTitle] = useState(script.title);
  useEffect(() => setTitle(script.title), [script.title]);

  const readyResearch = (researchList.data ?? []).filter(
    (item) => item.status === 'READY' || item.id === script.research?.id,
  );
  const brief = research?.brief ?? null;
  const chosen = new Set(script.factIds);

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== script.title) onPatch({ title: trimmed });
    else setTitle(script.title);
  };

  const toggleFact = (id: string, checked: boolean) => {
    const next = checked ? [...script.factIds, id] : script.factIds.filter((factId) => factId !== id);
    onPatch({ factIds: brief ? brief.facts.map((fact) => fact.id).filter((factId) => next.includes(factId)) : next });
  };

  return (
    <div className={styles.sidebar}>
      <Input
        label={COPY.title}
        value={title}
        maxLength={120}
        disabled={disabled}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={commitTitle}
        onKeyDown={(event) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
        }}
      />

      <div className={styles.group}>
        <Select
          id="script-base-research"
          label={COPY.research}
          value={script.research?.id ?? NONE}
          disabled={disabled}
          onChange={(event) => onPatch({ researchId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noResearch },
            ...readyResearch.map((item) => ({ value: item.id, label: item.title })),
          ]}
        />
        {script.research && (
          <Button asChild size="sm" variant="ghost" iconStart={<HiArrowTopRightOnSquare />}>
            <Link href={`${RESEARCH_HREF}/${script.research.id}`}>{COPY.openResearch}</Link>
          </Button>
        )}
        {script.research && research && !brief && <p className={styles.hint}>{COPY.noBrief}</p>}
      </div>

      {brief && brief.angles.length > 0 && (
        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.groupLegend}>{COPY.angle}</legend>
          {brief.angles.map((angle) => (
            <Radio
              key={angle.id}
              name="script-angle"
              checked={script.angleId === angle.id}
              onChange={() => onPatch({ angleId: angle.id })}
              label={angle.hook}
              description={angle.pitch || undefined}
            />
          ))}
          <Radio
            name="script-angle"
            checked={!script.angleId}
            onChange={() => onPatch({ angleId: null })}
            label={COPY.noAngle}
          />
        </fieldset>
      )}

      {brief && (
        <fieldset className={styles.group} disabled={disabled}>
          <legend className={styles.groupLegend}>{COPY.facts}</legend>
          <p className={styles.muted}>{COPY.factsHint}</p>
          {brief.facts.length === 0 ? (
            <p className={styles.hint}>{COPY.noFacts}</p>
          ) : (
            <>
              <div className={styles.row}>
                <Button size="sm" variant="ghost" onClick={() => onPatch({ factIds: brief.facts.map((fact) => fact.id) })}>
                  {COPY.all}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onPatch({ factIds: [] })}>
                  {COPY.none}
                </Button>
              </div>
              {brief.facts.map((fact, index) => (
                <Checkbox
                  key={fact.id}
                  checked={chosen.has(fact.id)}
                  onChange={(event) => toggleFact(fact.id, event.target.checked)}
                  label={
                    <span className={styles.factOption}>
                      <span className={styles.factNumber}>{factLabel(index)}</span>
                      <span>{fact.text}</span>
                    </span>
                  }
                  description={
                    fact.verdict ? (
                      <Badge tone={VERDICT_LABEL[fact.verdict].tone}>{VERDICT_LABEL[fact.verdict].label}</Badge>
                    ) : undefined
                  }
                />
              ))}
            </>
          )}
        </fieldset>
      )}

      <div className={styles.group}>
        <Select
          id="script-base-tone"
          label={COPY.tone}
          value={script.tone}
          disabled={disabled}
          onChange={(event) => onPatch({ tone: event.target.value as ScriptDraftTone })}
          options={TONE_OPTIONS}
        />
        <Select
          id="script-base-duration"
          label={COPY.duration}
          value={String(script.durationSeconds)}
          disabled={disabled}
          onChange={(event) => onPatch({ durationSeconds: Number(event.target.value) })}
          options={[...new Set([...DURATION_OPTIONS, script.durationSeconds])]
            .sort((left, right) => left - right)
            .map((seconds) => ({ value: String(seconds), label: `${seconds} s` }))}
        />
        <Select
          id="script-base-style"
          label={COPY.style}
          value={script.styleId ?? NONE}
          disabled={disabled}
          onChange={(event) => onPatch({ styleId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noStyle },
            ...VIDEO_STYLES.map((style) => ({ value: style.id, label: style.name })),
          ]}
        />
      </div>
    </div>
  );
}
