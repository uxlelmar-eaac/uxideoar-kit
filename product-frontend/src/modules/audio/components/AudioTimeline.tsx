'use client';

import type { CSSProperties } from 'react';
import { BLOCK_KIND_LABEL } from '@/modules/script/lib/scriptLabels';
import type { AudioTrackDetail } from '../api/audio-tracks.api';
import { formatMs } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';

/** Effects without a fixed length show as this wide on the ruler. */
const AUTO_SFX_MS = 1_500;

const COPY = {
  label: 'Línea de tiempo de la pista',
  voice: 'Voz',
  music: 'Música',
  effects: 'Efectos',
  noTake: 'sin toma',
  wholeTrack: 'Música de fondo',
  empty: 'Graba al menos un bloque para ver la línea de tiempo.',
};

interface Bar {
  key: string;
  startMs: number;
  durationMs: number;
  label: string;
  tone: string;
}

const spanStyle = (bar: Bar, totalMs: number): CSSProperties => ({
  left: `${(bar.startMs / totalMs) * 100}%`,
  width: `${Math.max(0.6, (Math.min(bar.durationMs, totalMs - bar.startMs) / totalMs) * 100)}%`,
});

function Lane({ title, bars, totalMs }: { title: string; bars: Bar[]; totalMs: number }) {
  return (
    <div className={styles.lane}>
      <span className={styles.laneTitle}>{title}</span>
      <div className={styles.laneTrack}>
        {bars.map((bar) => (
          <span
            key={bar.key}
            className={styles.bar}
            data-tone={bar.tone}
            style={spanStyle(bar, totalMs)}
            title={`${bar.label} · ${formatMs(bar.startMs)} – ${formatMs(bar.startMs + bar.durationMs)}`}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Voice, music and effect layers on one ruler, from the server's timeline. */
export function AudioTimeline({ track }: { track: AudioTrackDetail }) {
  const totalMs = track.timeline.reduce((end, entry) => Math.max(end, entry.startMs + entry.durationMs), 0);
  if (totalMs <= 0) return <p className={styles.hint}>{COPY.empty}</p>;
  const startOf = new Map(track.timeline.map((entry) => [entry.blockId, entry.startMs]));
  const kindOf = new Map(track.blocks.map((block) => [block.id, block.kind]));

  const voice: Bar[] = track.timeline.map((entry, index) => {
    const kind = kindOf.get(entry.blockId) ?? 'body';
    return {
      key: entry.blockId,
      startMs: entry.startMs,
      durationMs: entry.durationMs,
      label: `${index + 1}. ${BLOCK_KIND_LABEL[kind]}${entry.takeId ? '' : ` (${COPY.noTake})`}`,
      tone: entry.takeId ? kind : 'missing',
    };
  });

  const sections = track.musicPlan.sections;
  const music: Bar[] = !track.musicAsset
    ? []
    : sections.length === 0
      ? [{ key: 'bed', startMs: 0, durationMs: totalMs, label: COPY.wholeTrack, tone: 'music' }]
      : sections.map((section, index) => {
          const startMs = section.blockId ? (startOf.get(section.blockId) ?? 0) : 0;
          const next = sections.slice(index + 1).find((item) => item.blockId && startOf.has(item.blockId));
          const endMs = next?.blockId ? (startOf.get(next.blockId) ?? totalMs) : totalMs;
          return { key: section.id, startMs, durationMs: Math.max(0, endMs - startMs), label: section.label, tone: 'music' };
        });

  const effects: Bar[] = track.cues.map((cue) => ({
    key: cue.id,
    startMs: Math.min(totalMs, (cue.blockId ? (startOf.get(cue.blockId) ?? 0) : 0) + cue.offsetMs),
    durationMs: cue.durationMs ?? AUTO_SFX_MS,
    label: cue.prompt,
    tone: cue.url ? 'sfx' : 'missing',
  }));

  return (
    <figure className={styles.timeline} aria-label={COPY.label}>
      <Lane title={COPY.voice} bars={voice} totalMs={totalMs} />
      <Lane title={COPY.music} bars={music} totalMs={totalMs} />
      <Lane title={COPY.effects} bars={effects} totalMs={totalMs} />
      <figcaption className={styles.ruler}>
        <span>0:00</span>
        <span>{formatMs(totalMs / 2)}</span>
        <span>{formatMs(totalMs)}</span>
      </figcaption>
    </figure>
  );
}
