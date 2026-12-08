'use client';

import React, { useState } from 'react';
import { HiOutlineClock } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Input, Skeleton, StatusPage } from '@/common/ui';
import type { ScriptBlock, ScriptVersion } from '../api/scripts.api';
import { useScriptActions, useScriptVersions } from '../hooks/useScript';
import { VERSION_ORIGIN_LABEL, toNarration } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const COPY = {
  heading: 'Versiones',
  description:
    'Antes de cada cambio con IA se guarda la versión anterior. Guarda tú las que quieras conservar y restaura cualquiera: la actual también se guarda.',
  label: 'Nombre de la versión',
  placeholder: 'Ej. Antes de acortar',
  save: 'Guardar versión',
  emptyTitle: 'Todavía no hay versiones',
  emptyDescription: 'Aparecen cuando guardas una o cuando la IA cambia el guion.',
  compare: 'Comparar',
  restore: 'Restaurar',
  current: 'Ahora',
  words: (count: number) => `${count} palabras`,
  close: 'Cerrar comparación',
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** Above this the LCS table gets too heavy for the browser; long scripts compare whole. */
const MAX_DIFF_CELLS = 2_000_000;

type DiffPart = { text: string; kind: 'same' | 'added' | 'removed' };

/** Word-level diff (longest common subsequence), enough for a few hundred words. */
export function diffWords(before: string, after: string): DiffPart[] {
  const left = before.split(/(\s+)/);
  const right = after.split(/(\s+)/);
  if (left.length * right.length > MAX_DIFF_CELLS) {
    return [
      { text: before, kind: 'removed' },
      { text: after, kind: 'added' },
    ];
  }
  const table: number[][] = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      table[i][j] = left[i] === right[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart['kind']) => {
    const last = parts.at(-1);
    if (last && last.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      push(left[i], 'same');
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      push(left[i], 'removed');
      i += 1;
    } else {
      push(right[j], 'added');
      j += 1;
    }
  }
  while (i < left.length) push(left[i++], 'removed');
  while (j < right.length) push(right[j++], 'added');
  return parts;
}

function Compare({ version, blocks, onClose }: { version: ScriptVersion; blocks: ScriptBlock[]; onClose: () => void }) {
  const parts = diffWords(toNarration(version.blocks), toNarration(blocks));
  return (
    <div className={styles.stack}>
      <div className={styles.compare}>
        <div className={styles.comparePane}>
          <span className={styles.muted}>{version.label}</span>
          <p className={styles.compareText}>
            {parts
              .filter((part) => part.kind !== 'added')
              .map((part, index) => (
                <span key={index} className={part.kind === 'removed' ? styles.diffRemoved : undefined}>
                  {part.text}
                </span>
              ))}
          </p>
        </div>
        <div className={styles.comparePane}>
          <span className={styles.muted}>{COPY.current}</span>
          <p className={styles.compareText}>
            {parts
              .filter((part) => part.kind !== 'removed')
              .map((part, index) => (
                <span key={index} className={part.kind === 'added' ? styles.diffAdded : undefined}>
                  {part.text}
                </span>
              ))}
          </p>
        </div>
      </div>
      <div className={styles.row}>
        <span className={styles.spacer} />
        <Button size="sm" variant="ghost" onClick={onClose}>
          {COPY.close}
        </Button>
      </div>
    </div>
  );
}

/** «Versiones»: saved and automatic snapshots, compared word by word with the current text and restorable. */
export function ScriptVersionsView({
  scriptId,
  blocks,
  onError,
}: {
  scriptId: string;
  blocks: ScriptBlock[];
  onError: (error: Error) => void;
}) {
  const versions = useScriptVersions(scriptId, true);
  const { saveVersion, restore } = useScriptActions(scriptId);
  const [label, setLabel] = useState('');
  const [comparing, setComparing] = useState<ScriptVersion | null>(null);
  const hasText = Boolean(toNarration(blocks));
  const list = versions.data ?? [];

  return (
    <div className={styles.stack}>
      <header className={styles.stack}>
        <h2 className={styles.sectionTitle}>{COPY.heading}</h2>
        <p className={styles.hint}>{COPY.description}</p>
      </header>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          saveVersion.mutate(label.trim() || undefined, { onSuccess: () => setLabel(''), onError });
        }}
      >
        <Input
          label={COPY.label}
          hideLabel
          placeholder={COPY.placeholder}
          value={label}
          maxLength={120}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button type="submit" variant="secondary" loading={saveVersion.isPending} disabled={!hasText}>
          {COPY.save}
        </Button>
      </form>

      {comparing && <Compare version={comparing} blocks={blocks} onClose={() => setComparing(null)} />}

      {versions.isLoading && <Skeleton lines={4} />}
      {versions.isSuccess && list.length === 0 && (
        <StatusPage compact icon={<HiOutlineClock />} title={COPY.emptyTitle} description={COPY.emptyDescription} />
      )}
      {list.length > 0 && (
        <BoxedList>
          {list.map((version) => (
            <ActionRow
              key={version.id}
              selected={comparing?.id === version.id}
              prefix={<HiOutlineClock size={20} />}
              title={version.label}
              subtitle={`${VERSION_ORIGIN_LABEL[version.origin] ?? version.origin} · ${formatDate(version.createdAt)} · ${COPY.words(version.wordCount)}`}
              suffix={
                <div className={styles.row}>
                  <Button size="sm" variant="ghost" onClick={() => setComparing(version)}>
                    {COPY.compare}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={restore.isPending && restore.variables === version.id}
                    onClick={() => restore.mutate(version.id, { onSuccess: () => setComparing(null), onError })}
                  >
                    {COPY.restore}
                  </Button>
                </div>
              }
            />
          ))}
        </BoxedList>
      )}
    </div>
  );
}
