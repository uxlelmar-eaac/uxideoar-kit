'use client';

import { Button, Input, Select } from '@/common/ui';
import type { SubtitleRange } from '@/shared/subtitle-style';
import type { SubtitleStyleView } from '../api/subtitles.api';
import styles from '../styles/Subtitles.module.css';

const COPY = {
  title: 'Tramos con otro estilo',
  hint: 'Los subtítulos de un tramo usan otro estilo (por ejemplo, el gancho del inicio). Los números son los de la lista de subtítulos.',
  add: 'Añadir tramo',
  remove: 'Quitar',
  from: 'Desde',
  to: 'Hasta',
  style: 'Estilo',
};

/** Edits `[{ fromCue, toCue, styleId }]` (0-based in data, 1-based on screen). */
export function SubtitleRangesEditor({
  ranges,
  cueCount,
  styles: options,
  onChange,
}: {
  ranges: readonly SubtitleRange[];
  cueCount: number;
  styles: readonly SubtitleStyleView[];
  onChange: (ranges: SubtitleRange[]) => void;
}) {
  const max = Math.max(1, cueCount);
  const clamp = (value: number) => Math.min(max, Math.max(1, Math.round(value || 1))) - 1;
  const update = (index: number, patch: Partial<SubtitleRange>) =>
    onChange(
      ranges.map((range, at) => {
        if (at !== index) return range;
        const next = { ...range, ...patch };
        return next.toCue < next.fromCue ? { ...next, toCue: next.fromCue } : next;
      }),
    );
  return (
    <section className={styles.panel} aria-labelledby="ranges-title">
      <div className={styles.toolbar}>
        <h3 id="ranges-title" className={styles.title}>
          {COPY.title}
        </h3>
        <Button
          size="sm"
          variant="secondary"
          disabled={options.length === 0}
          onClick={() =>
            onChange([
              ...ranges,
              { fromCue: 0, toCue: Math.min(2, max - 1), styleId: options[0].id },
            ])
          }
        >
          {COPY.add}
        </Button>
      </div>
      <p className={styles.hint}>{COPY.hint}</p>
      <ul className={styles.list}>
        {ranges.map((range, index) => (
          <li key={index} className={styles.listRow}>
            <Input
              label={COPY.from}
              type="number"
              min={1}
              max={max}
              value={range.fromCue + 1}
              onChange={event => update(index, { fromCue: clamp(Number(event.target.value)) })}
            />
            <Input
              label={COPY.to}
              type="number"
              min={1}
              max={max}
              value={range.toCue + 1}
              onChange={event => update(index, { toCue: clamp(Number(event.target.value)) })}
            />
            <Select
              id={`range-style-${index}`}
              label={COPY.style}
              value={range.styleId}
              onChange={event => update(index, { styleId: event.target.value })}
              options={options.map(style => ({ value: style.id, label: style.name }))}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange(ranges.filter((_, at) => at !== index))}
            >
              {COPY.remove}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
