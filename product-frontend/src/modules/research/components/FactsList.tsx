'use client';

import React, { useId, useState } from 'react';
import {
  HiCheckBadge,
  HiExclamationTriangle,
  HiOutlinePencilSquare,
  HiOutlineShieldCheck,
  HiOutlineTrash,
  HiXCircle,
} from 'react-icons/hi2';
import { Badge, Button, Chip, IconButton, Input, Textarea } from '@/common/ui';
import type { BriefFact, FactVerdict, ResearchSource } from '../api/research.api';
import { hostOf, VERDICT_LABEL } from '../lib/researchLabels';
import styles from '../styles/BriefSections.module.css';

const COPY = {
  title: 'Hechos clave',
  description:
    'Lo que el guion puede afirmar. Cada hecho muestra las fuentes que lo respaldan: tócalas para leerlas.',
  check: 'Verificar hechos',
  checking: 'Verificando…',
  checkHint: 'Compara cada hecho con tus fuentes y lo marca como respaldado, en disputa o sin respaldo.',
  unverified: 'sin verificar',
  sources: 'Fuentes',
  noSource: 'Sin fuente',
  noSourceHint: 'Ninguna fuente lo respalda: verifícalo antes de usarlo.',
  cite: (n: number, name: string) => `Leer la fuente ${n}: ${name}`,
  edit: 'Editar hecho',
  remove: 'Quitar hecho',
  editLabel: (n: number) => `Hecho ${n}`,
  save: 'Guardar',
  cancel: 'Cancelar',
  addLabel: 'Agregar un hecho',
  addPlaceholder: 'Escribe un hecho que quieras que el guion use…',
  add: 'Agregar',
  empty: 'Todavía no hay hechos. Agrega uno o vuelve a investigar.',
};

const VERDICT_ICON: Record<FactVerdict, React.ReactNode> = {
  supported: <HiCheckBadge />,
  disputed: <HiExclamationTriangle />,
  unsupported: <HiXCircle />,
};

const VERDICT_ORDER: FactVerdict[] = ['supported', 'disputed', 'unsupported'];

export interface FactsListProps {
  facts: BriefFact[];
  sources: ResearchSource[];
  onChange: (facts: BriefFact[]) => void;
  onCite: (sourceId: string) => void;
  onFactCheck?: () => void;
  checking?: boolean;
}

function sourceName(source: ResearchSource): string {
  return hostOf(source.url) ?? (source.title.length > 28 ? `${source.title.slice(0, 28)}…` : source.title);
}

function FactItem({
  fact,
  index,
  sources,
  onCite,
  onSave,
  onRemove,
}: {
  fact: BriefFact;
  index: number;
  sources: ResearchSource[];
  onCite: (sourceId: string) => void;
  onSave: (text: string) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(fact.text);
  const verdict = fact.verdict ? VERDICT_LABEL[fact.verdict] : null;
  const cited = fact.sourceIds.flatMap((id) => {
    const position = sources.findIndex((source) => source.id === id);
    return position >= 0 ? [{ id, n: position + 1, name: sourceName(sources[position]) }] : [];
  });

  const startEdit = () => {
    setDraft(fact.text);
    setEditing(true);
  };
  const commit = () => {
    const text = draft.trim();
    if (text && text !== fact.text) onSave(text);
    setEditing(false);
  };

  return (
    <li className={styles.fact} data-verdict={fact.verdict ?? 'none'}>
      <span className={styles.factNumber} aria-hidden="true">
        {index + 1}
      </span>
      <div className={styles.factBody}>
        {editing ? (
          <div className={styles.factEdit}>
            <Textarea
              label={COPY.editLabel(index + 1)}
              hideLabel
              autoGrow
              rows={2}
              autoFocus
              value={draft}
              maxLength={600}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  commit();
                } else if (event.key === 'Escape') {
                  setEditing(false);
                }
              }}
            />
            <div className={styles.factEditActions}>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                {COPY.cancel}
              </Button>
              <Button size="sm" onClick={commit} disabled={!draft.trim()}>
                {COPY.save}
              </Button>
            </div>
          </div>
        ) : (
          <p className={styles.factText}>{fact.text}</p>
        )}
        <div className={styles.factMeta}>
          {verdict && fact.verdict && (
            <Badge tone={verdict.tone} icon={VERDICT_ICON[fact.verdict]}>
              {verdict.label}
            </Badge>
          )}
          {cited.length > 0 ? (
            <>
              <span className={styles.factMetaLabel}>{COPY.sources}:</span>
              {cited.map(({ id, n, name }) => (
                <Chip key={id} className={styles.citeChip} aria-label={COPY.cite(n, name)} onClick={() => onCite(id)}>
                  <span className={styles.citeNumber}>{n}</span>
                  {name}
                </Chip>
              ))}
            </>
          ) : (
            <Badge tone="warning" emphasis="outline" title={COPY.noSourceHint}>
              {COPY.noSource}
            </Badge>
          )}
        </div>
      </div>
      {!editing && (
        <div className={styles.factActions}>
          <IconButton size="sm" aria-label={COPY.edit} icon={<HiOutlinePencilSquare />} onClick={startEdit} />
          <IconButton size="sm" aria-label={COPY.remove} icon={<HiOutlineTrash />} onClick={onRemove} />
        </div>
      )}
    </li>
  );
}

/** Numbered, editable facts with their sources by name, verification state and a way to check them. */
export function FactsList({ facts, sources, onChange, onCite, onFactCheck, checking = false }: FactsListProps) {
  const titleId = useId();
  const [newFact, setNewFact] = useState('');
  const counts = VERDICT_ORDER.map((verdict) => ({
    verdict,
    count: facts.filter((fact) => fact.verdict === verdict).length,
  })).filter((item) => item.count > 0);
  const unverified = facts.filter((fact) => !fact.verdict).length;

  const addFact = (event: React.FormEvent) => {
    event.preventDefault();
    const text = newFact.trim();
    if (!text) return;
    onChange([...facts, { id: `u${Date.now().toString(36)}`, text, sourceIds: [] }]);
    setNewFact('');
  };

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <header className={styles.sectionHeaderRow}>
        <div>
          <h2 id={titleId} className={styles.sectionTitle}>
            {COPY.title} <span className={styles.sectionCount}>{facts.length}</span>
          </h2>
          <p className={styles.sectionDescription}>{COPY.description}</p>
        </div>
        {onFactCheck && (
          <Button
            size="sm"
            variant="secondary"
            iconStart={<HiOutlineShieldCheck />}
            loading={checking}
            loadingLabel={COPY.checking}
            disabled={facts.length === 0}
            title={COPY.checkHint}
            onClick={onFactCheck}
          >
            {COPY.check}
          </Button>
        )}
      </header>

      {facts.length > 0 && (
        <div className={styles.verdictSummary}>
          {counts.map(({ verdict, count }) => (
            <Badge key={verdict} tone={VERDICT_LABEL[verdict].tone} icon={VERDICT_ICON[verdict]}>
              {count} {VERDICT_LABEL[verdict].label.toLowerCase()}
            </Badge>
          ))}
          {unverified > 0 && (
            <Badge tone="neutral">
              {unverified} {COPY.unverified}
            </Badge>
          )}
        </div>
      )}

      <ol className={styles.facts}>
        {facts.length === 0 && <li className={styles.factsEmpty}>{COPY.empty}</li>}
        {facts.map((fact, index) => (
          <FactItem
            key={fact.id}
            fact={fact}
            index={index}
            sources={sources}
            onCite={onCite}
            onSave={(text) =>
              onChange(facts.map((item) => (item.id === fact.id ? { ...item, text, verdict: undefined } : item)))
            }
            onRemove={() => onChange(facts.filter((item) => item.id !== fact.id))}
          />
        ))}
      </ol>

      <form className={styles.addFact} onSubmit={addFact}>
        <Input
          label={COPY.addLabel}
          hideLabel
          placeholder={COPY.addPlaceholder}
          value={newFact}
          maxLength={600}
          onChange={(event) => setNewFact(event.target.value)}
        />
        <Button type="submit" size="sm" variant="secondary" disabled={!newFact.trim()}>
          {COPY.add}
        </Button>
      </form>
    </section>
  );
}
