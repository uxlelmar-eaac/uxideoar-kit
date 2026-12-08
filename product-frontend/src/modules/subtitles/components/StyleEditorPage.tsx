'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Banner, Button, Input, SegmentedControl, Skeleton } from '@/common/ui';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import type { SubtitleStyle } from '@/shared/subtitle-style';
import type { SubtitleStyleView } from '../api/subtitles.api';
import {
  isMigrationPending,
  MIGRATION_PENDING,
  useSubtitleActions,
  useSubtitleFonts,
  useSubtitleStyle,
  useSubtitleStyleUsage,
} from '../hooks/useSubtitles';
import {
  PREVIEW_CANVAS,
  PREVIEW_FORMATS,
  previewAss,
  SAMPLE_LOOP_MS,
  type PreviewFormat,
} from '../lib/previewAss';
import { usePreviewMeasurer } from '../lib/fontMetrics';
import { blockHeightShare, undoBack, undoPush, undoStart, type UndoState } from '../lib/styleEdit';
import styles from '../styles/Subtitles.module.css';
import { StyleControlsLook } from './StyleControlsLook';
import { StyleControlsMotion } from './StyleControlsMotion';
import { SubtitlePreview } from './SubtitlePreview';

const COPY = {
  title: 'Editar estilo de subtítulos',
  back: '← Estilos',
  name: 'Nombre',
  format: 'Formato de la vista previa',
  undo: 'Deshacer',
  save: 'Guardar',
  saving: 'Guardando…',
  saved: 'Estilo guardado.',
  copied: 'Guardamos tus cambios en una copia personal del estilo del sistema.',
  reset: 'Restablecer',
  resetDone: 'El estilo volvió al original del sistema.',
  reapply: (n: number) => `Reaplicar en ${n} ${n === 1 ? 'video' : 'videos'}`,
  reapplied: (n: number) => `Reaplicando los subtítulos en ${n} ${n === 1 ? 'render' : 'renders'}…`,
  system:
    'Es un estilo del sistema: al guardar se crea tu copia personal y tus videos pasan a usarla.',
  missingFont: 'Una fuente propia de este estilo ya no existe: se dibuja con DejaVu Sans.',
  tooTall: 'En vertical el bloque ocupa más de un tercio del alto: puede tapar el video.',
  unsaved: 'Cambios sin guardar',
};

function Editor({ view }: { view: SubtitleStyleView }) {
  const router = useRouter();
  const fonts = useSubtitleFonts();
  const usage = useSubtitleStyleUsage(view.id);
  const actions = useSubtitleActions();
  const [history, setHistory] = useState<UndoState<SubtitleStyle>>(() => undoStart(view.style));
  const [name, setName] = useState(view.name);
  const [format, setFormat] = useState<PreviewFormat>('9:16');
  const [message, setMessage] = useState<string | null>(null);
  const style = history.present;
  const dirty =
    useMemo(() => JSON.stringify(style) !== JSON.stringify(view.style), [style, view.style]) ||
    name !== view.name;
  const userFonts = useMemo(() => fonts.data?.user ?? [], [fonts.data]);
  const measure = usePreviewMeasurer();
  const preview = useMemo(
    () =>
      previewAss({
        styles: { main: style },
        mainStyleId: 'main',
        format,
        userFonts,
        measure,
      }),
    [style, format, userFonts, measure],
  );
  const missingFont =
    fonts.isSuccess &&
    [style.text.font, style.emphasis.font].some(
      font => font?.source === 'user' && !userFonts.some(face => face.family === font.id),
    );
  const tooTall = blockHeightShare(style, PREVIEW_CANVAS['9:16']) > 1 / 3;
  const fail = (error: Error) => setMessage(error.message);
  const used = usage.data?.count ?? 0;

  const save = () =>
    actions.update.mutate(
      { id: view.id, changes: { name: name.trim() || view.name, style } },
      {
        onError: fail,
        onSuccess: saved => {
          if (saved.id !== view.id) {
            setMessage(COPY.copied);
            router.replace(`/app/subtitulos/estilos/${saved.id}`);
          } else setMessage(COPY.saved);
        },
      },
    );

  return (
    <div className={styles.editor}>
      <div className={styles.editorPreview}>
        <SubtitlePreview
          ass={preview.ass}
          faces={preview.faces}
          format={format}
          loopMs={SAMPLE_LOOP_MS}
        />
        <SegmentedControl
          label={COPY.format}
          hideLabel
          size="sm"
          options={PREVIEW_FORMATS.map(value => ({ value, label: value }))}
          value={format}
          onChange={setFormat}
        />
        {missingFont && <p className={styles.error}>{COPY.missingFont}</p>}
        {tooTall && <p className={styles.hint}>{COPY.tooTall}</p>}
      </div>
      <div className={styles.controls}>
        <div className={styles.toolbar}>
          <Link href="/app/subtitulos">{COPY.back}</Link>
          <div className={styles.row}>
            {dirty && <span className={styles.hint}>{COPY.unsaved}</span>}
            <Button
              size="sm"
              variant="ghost"
              disabled={history.past.length === 0}
              onClick={() => setHistory(undoBack)}
            >
              {COPY.undo}
            </Button>
            {view.baseSystemKey && (
              <Button
                size="sm"
                variant="secondary"
                disabled={actions.reset.isPending}
                onClick={() =>
                  actions.reset.mutate(view.id, {
                    onError: fail,
                    onSuccess: reset => {
                      setHistory(undoStart(reset.style));
                      setMessage(COPY.resetDone);
                    },
                  })
                }
              >
                {COPY.reset}
              </Button>
            )}
            {used > 0 && view.kind === 'custom' && (
              <Button
                size="sm"
                variant="secondary"
                disabled={dirty || actions.reapplyStyle.isPending}
                onClick={() =>
                  actions.reapplyStyle.mutate(view.id, {
                    onError: fail,
                    onSuccess: r => setMessage(COPY.reapplied(r.queued)),
                  })
                }
              >
                {COPY.reapply(used)}
              </Button>
            )}
            <Button size="sm" disabled={!dirty || actions.update.isPending} onClick={save}>
              {actions.update.isPending ? COPY.saving : COPY.save}
            </Button>
          </div>
        </div>
        {message && (
          <p className={styles.hint} role="status">
            {message}
          </p>
        )}
        {view.kind === 'system' && <Banner tone="info">{COPY.system}</Banner>}
        <Input
          label={COPY.name}
          value={name}
          maxLength={80}
          onChange={event => setName(event.target.value)}
        />
        <StyleControlsLook
          style={style}
          fonts={fonts.data}
          onChange={next => setHistory(state => undoPush(state, next))}
        />
        <StyleControlsMotion
          style={style}
          fonts={fonts.data}
          onChange={next => setHistory(state => undoPush(state, next))}
        />
      </div>
    </div>
  );
}

/** `/app/subtitulos/estilos/[id]`: libass preview on top, grouped controls below. */
export default function StyleEditorPage({ id }: { id: string }) {
  const query = useSubtitleStyle(id);
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={query.isFetching} />
      {query.isLoading && <Skeleton variant="block" height="20rem" />}
      {query.isError && (
        <Banner tone={isMigrationPending(query.error) ? 'warning' : 'error'}>
          {isMigrationPending(query.error) ? MIGRATION_PENDING : query.error.message}
        </Banner>
      )}
      {query.data && <Editor key={query.data.id} view={query.data} />}
    </div>
  );
}
