'use client';

import { useEffect, useState } from 'react';
import { HiOutlineScissors, HiOutlineSparkles, HiPlus } from 'react-icons/hi2';
import { Button, Input, Select } from '@/common/ui';
import type { RenderJob } from '@/modules/studio/api/render-jobs.api';
import { useRenderTemplatesQuery } from '@/modules/studio/hooks/useRenderJobs';
import type { VideoCut, VideoCutInput, VideoDetail } from '../api/videos.api';
import type { useVideoActions } from '../hooks/useVideo';
import { MIN_CLIP_MS, VERTICAL_FORMAT, chapterStamp, formatLabel, formatMs, parseStamp } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { RenderJobCard } from './RenderJobCard';

const COPY = {
  title: 'Cortes',
  hint: 'Clips cortos sacados del video para reels y shorts. Se renderizan con el logo de la marca, sin entrada ni cierre.',
  propose: 'Proponer con IA',
  proposing: 'Buscando momentos…',
  proposed: 'Cortes propuestos: revísalos antes de renderizar.',
  add: 'Añadir corte',
  empty: 'Todavía no hay cortes. Pide a la IA que proponga los mejores momentos o añade uno a mano.',
  name: 'Nombre',
  start: 'Inicio',
  end: 'Fin',
  format: 'Formato',
  save: 'Guardar',
  render: 'Renderizar corte',
  remove: 'Borrar',
  badStamp: 'Usa minutos:segundos, p. ej. 0:45.',
  tooShort: `Un corte dura al menos ${MIN_CLIP_MS / 1000} s.`,
  newCut: (index: number) => `Corte ${index}`,
  length: (ms: number) => `Dura ${formatMs(ms)}`,
  queued: 'Corte en cola de render.',
};

type Actions = ReturnType<typeof useVideoActions>;

function CutRow({
  cut,
  renders,
  actions,
  formatOptions,
  onDone,
  onError,
  disabled,
}: {
  cut: VideoCut;
  renders: RenderJob[];
  actions: Actions;
  formatOptions: Array<{ value: string; label: string }>;
  onDone: (message: string) => void;
  onError: (error: Error) => void;
  disabled: boolean;
}) {
  const [title, setTitle] = useState(cut.title);
  const [start, setStart] = useState(chapterStamp(cut.startMs));
  const [end, setEnd] = useState(chapterStamp(cut.endMs));
  const [formatId, setFormatId] = useState(cut.formatId);
  useEffect(() => {
    setTitle(cut.title);
    setStart(chapterStamp(cut.startMs));
    setEnd(chapterStamp(cut.endMs));
    setFormatId(cut.formatId);
  }, [cut]);

  const startMs = parseStamp(start);
  const endMs = parseStamp(end);
  const badStamp = startMs === null || endMs === null;
  const tooShort = !badStamp && endMs - startMs < MIN_CLIP_MS;
  const dirty =
    title !== cut.title || startMs !== cut.startMs || endMs !== cut.endMs || formatId !== cut.formatId;
  const latest = renders.find((job) => job.cutId === cut.id);

  const save = (after?: () => void) => {
    if (badStamp || tooShort) return;
    const input: VideoCutInput = { title: title.trim() || cut.title, startMs, endMs, formatId };
    actions.updateCut.mutate({ cutId: cut.id, input }, { onSuccess: () => after?.(), onError });
  };
  const render = () => {
    const go = () => actions.renderCut.mutate(cut.id, { onSuccess: () => onDone(COPY.queued), onError });
    if (dirty) save(go);
    else go();
  };

  return (
    <li className={styles.card}>
      <div className={styles.rowEnd}>
        <div className={styles.grow}>
          <Input label={COPY.name} value={title} maxLength={80} disabled={disabled} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <Input
          className={styles.stamp}
          label={COPY.start}
          value={start}
          inputMode="decimal"
          disabled={disabled}
          onChange={(event) => setStart(event.target.value)}
        />
        <Input
          className={styles.stamp}
          label={COPY.end}
          value={end}
          inputMode="decimal"
          disabled={disabled}
          onChange={(event) => setEnd(event.target.value)}
        />
        <Select
          id={`cut-format-${cut.id}`}
          label={COPY.format}
          value={formatId}
          disabled={disabled}
          onChange={(event) => setFormatId(event.target.value)}
          options={formatOptions}
        />
      </div>
      {badStamp && <p className={styles.error}>{COPY.badStamp}</p>}
      {tooShort && <p className={styles.error}>{COPY.tooShort}</p>}
      {!badStamp && !tooShort && <p className={styles.muted}>{COPY.length(endMs - startMs)}</p>}
      {cut.reason && <p className={styles.hint}>{cut.reason}</p>}
      <div className={styles.row}>
        <Button
          size="sm"
          iconStart={<HiOutlineScissors />}
          disabled={disabled || badStamp || tooShort}
          loading={actions.renderCut.isPending && actions.renderCut.variables === cut.id}
          onClick={render}
        >
          {COPY.render}
        </Button>
        {dirty && (
          <Button size="sm" variant="secondary" disabled={disabled || badStamp || tooShort} onClick={() => save()}>
            {COPY.save}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={disabled}
          loading={actions.deleteCut.isPending && actions.deleteCut.variables === cut.id}
          onClick={() => actions.deleteCut.mutate(cut.id, { onError })}
        >
          {COPY.remove}
        </Button>
      </div>
      {latest && (
        <ul className={styles.renderGrid}>
          <RenderJobCard job={latest} title={cut.title} />
        </ul>
      )}
    </li>
  );
}

/** Short clips cut from the video: proposed by the model or made by hand, each rendered on its own. */
export function VideoCutsView({
  video,
  renders,
  actions,
  durationMs,
  onDone,
  onError,
  disabled,
}: {
  video: VideoDetail;
  renders: RenderJob[];
  actions: Actions;
  durationMs: number | null;
  onDone: (message: string) => void;
  onError: (error: Error) => void;
  disabled: boolean;
}) {
  const templates = useRenderTemplatesQuery();
  const formatOptions = (templates.data ?? [{ id: VERTICAL_FORMAT }]).map((template) => ({
    value: template.id,
    label: formatLabel(template.id),
  }));
  const add = () => {
    const last = video.cuts[video.cuts.length - 1];
    const startMs = last ? last.endMs : 0;
    const endMs = Math.max(startMs + 15_000, durationMs ? Math.min(durationMs, startMs + 30_000) : startMs + 30_000);
    actions.addCut.mutate(
      {
        title: COPY.newCut(video.cuts.length + 1),
        startMs,
        endMs,
        formatId: video.formats.includes(VERTICAL_FORMAT) ? VERTICAL_FORMAT : (video.formats[0] ?? VERTICAL_FORMAT),
      },
      { onError },
    );
  };

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-cuts">
        <h2 id="video-cuts" className={styles.sectionTitle}>
          {COPY.title}
        </h2>
        <p className={styles.hint}>{COPY.hint}</p>
        <div className={styles.row}>
          <Button
            iconStart={<HiOutlineSparkles />}
            loading={actions.proposeCuts.isPending}
            loadingLabel={COPY.proposing}
            disabled={disabled}
            onClick={() => actions.proposeCuts.mutate(undefined, { onSuccess: () => onDone(COPY.proposed), onError })}
          >
            {COPY.propose}
          </Button>
          <Button variant="secondary" iconStart={<HiPlus />} loading={actions.addCut.isPending} disabled={disabled} onClick={add}>
            {COPY.add}
          </Button>
        </div>
      </section>
      {video.cuts.length === 0 && <p className={styles.hint}>{COPY.empty}</p>}
      <ul className={styles.cuts}>
        {video.cuts.map((cut) => (
          <CutRow
            key={cut.id}
            cut={cut}
            renders={renders}
            actions={actions}
            formatOptions={formatOptions}
            onDone={onDone}
            onError={onError}
            disabled={disabled}
          />
        ))}
      </ul>
    </div>
  );
}
