'use client';

import { useRef } from 'react';
import { HiCheck, HiOutlineMicrophone, HiOutlineTrash } from 'react-icons/hi2';
import { Badge, Button, IconButton, Textarea } from '@/common/ui';
import { BLOCK_KIND_LABEL } from '@/modules/script/lib/scriptLabels';
import type { AudioTake, TrackBlock } from '../api/audio-tracks.api';
import { formatMs, PAUSE_MARK } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';

const COPY = {
  text: (kind: string) => `Texto narrado · ${kind}`,
  pause: 'Pausa',
  emphasis: 'Énfasis',
  record: 'Grabar toma',
  rerecord: 'Otra toma',
  recording: 'Grabando…',
  takes: 'Tomas',
  noTakes: 'Sin tomas todavía.',
  chosen: 'Elegida',
  choose: 'Elegir',
  outdated: 'Desactualizada',
  outdatedHint: 'El texto cambió después de grabarla.',
  stale: 'El guion cambió en este bloque',
  remove: 'Borrar toma',
  take: (index: number) => `Toma ${index}`,
};

export interface AudioBlockRowProps {
  block: TrackBlock;
  takes: AudioTake[];
  stale: boolean;
  onText: (text: string) => void;
  onRecord: () => void;
  recording: boolean;
  onChoose: (takeId: string) => void;
  onDelete: (takeId: string) => void;
  disabled: boolean;
}

/** One script block: its narration text with marks, and the takes recorded from it. */
export function AudioBlockRow({
  block,
  takes,
  stale,
  onText,
  onRecord,
  recording,
  onChoose,
  onDelete,
  disabled,
}: AudioBlockRowProps) {
  const input = useRef<HTMLTextAreaElement | null>(null);

  /** Wraps the selection (or inserts at the cursor) and keeps the caret after the mark. */
  const mark = (before: string, after = '') => {
    const element = input.current;
    const start = element?.selectionStart ?? block.text.length;
    const end = element?.selectionEnd ?? block.text.length;
    const selected = block.text.slice(start, end);
    const next = `${block.text.slice(0, start)}${before}${selected}${after}${block.text.slice(end)}`;
    onText(next);
    const caret = start + before.length + selected.length + after.length;
    window.requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(caret, caret);
    });
  };

  return (
    <li className={styles.block} data-kind={block.kind}>
      <div className={styles.blockHead}>
        <Badge tone={block.kind === 'hook' ? 'accent' : block.kind === 'cta' ? 'brand' : 'neutral'}>
          {BLOCK_KIND_LABEL[block.kind]}
        </Badge>
        {stale && <Badge tone="warning">{COPY.stale}</Badge>}
        <span className={styles.spacer} />
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => mark(` ${PAUSE_MARK} `)}>
          {COPY.pause}
        </Button>
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => mark('*', '*')}>
          {COPY.emphasis}
        </Button>
      </div>
      <Textarea
        ref={input}
        label={COPY.text(BLOCK_KIND_LABEL[block.kind])}
        hideLabel
        autoGrow
        rows={2}
        value={block.text}
        disabled={disabled}
        onChange={(event) => onText(event.target.value)}
      />
      <div className={styles.row}>
        <Button
          size="sm"
          variant={takes.length === 0 ? 'primary' : 'secondary'}
          iconStart={<HiOutlineMicrophone />}
          loading={recording}
          loadingLabel={COPY.recording}
          disabled={disabled || !block.text.trim()}
          onClick={onRecord}
        >
          {takes.length === 0 ? COPY.record : COPY.rerecord}
        </Button>
      </div>
      {takes.length === 0 ? (
        <p className={styles.muted}>{COPY.noTakes}</p>
      ) : (
        <ul className={styles.takes} aria-label={COPY.takes}>
          {takes.map((take, index) => (
            <li key={take.id} className={styles.take} data-chosen={take.chosen}>
              <span className={styles.takeLabel}>{COPY.take(takes.length - index)}</span>
              <audio className={styles.player} controls preload="none" src={take.url} />
              <span className={styles.muted}>{formatMs(take.durationMs)}</span>
              {take.outdated && (
                <Badge tone="warning" title={COPY.outdatedHint}>
                  {COPY.outdated}
                </Badge>
              )}
              {take.chosen ? (
                <Badge tone="success" icon={<HiCheck aria-hidden="true" />}>
                  {COPY.chosen}
                </Badge>
              ) : (
                <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChoose(take.id)}>
                  {COPY.choose}
                </Button>
              )}
              <IconButton
                size="sm"
                aria-label={COPY.remove}
                icon={<HiOutlineTrash />}
                disabled={disabled}
                onClick={() => onDelete(take.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
