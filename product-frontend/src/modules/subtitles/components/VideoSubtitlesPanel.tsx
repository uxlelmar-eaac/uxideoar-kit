'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Banner, Button, Select, Skeleton } from '@/common/ui';
import {
  patchRenderSubtitles,
  reburnRenderSubtitles,
  renderArtifactUrl,
} from '@/modules/studio/api/render-jobs.api';
import SubtitleCuesEditor from '@/modules/studio/components/SubtitleCuesEditor';
import { formatDateTime } from '@/modules/video/components/RenderJobCard';
import { formatLabel } from '@/modules/video/lib/videoLabels';
import { cuesFromSrt, type SubtitleRange } from '@/shared/subtitle-style';
import { getRenderSubtitleCues, type EmphasisMarks } from '../api/subtitles.api';
import {
  isMigrationPending,
  MIGRATION_PENDING,
  useSubtitleActions,
  useSubtitleFonts,
  useSubtitleStyles,
  useVideoSubtitles,
} from '../hooks/useSubtitles';
import { cueWindow, formatOfTemplate, previewAss } from '../lib/previewAss';
import { usePreviewMeasurer } from '../lib/fontMetrics';
import styles from '../styles/Subtitles.module.css';
import { EmphasisEditor } from './EmphasisEditor';
import { SubtitlePreview } from './SubtitlePreview';
import { SubtitleRangesEditor } from './SubtitleRangesEditor';

const MAIN = 'main';

const COPY = {
  main: 'Estilo principal',
  follow: 'El del kit de marca (o Clásico)',
  burn: 'Quemar en el video',
  burnFollow: 'Según el estilo',
  burnOn: 'Sí, quemar',
  burnOff: 'No: MP4 limpio y .srt aparte',
  save: 'Guardar estilo y tramos',
  saved: 'Guardado. Pulsa «Reaplicar» para ver el cambio en los renders.',
  reapply: 'Reaplicar',
  reapplying: 'Reaplicando subtítulos…',
  reapplied: (n: number) => `Reaplicando en ${n} ${n === 1 ? 'render' : 'renders'}.`,
  render: 'Render',
  noRenders: 'Renderiza el video para editar sus subtítulos.',
  noBase: 'Este render es anterior a los estilos: se volverá a renderizar una vez.',
  text: 'Texto de los subtítulos',
  textSaved: 'Texto guardado en el .srt del render.',
  reburned: 'Reaplicando los subtítulos al render…',
  edit: 'Editar estilo',
};

/** Style, ranges, cues, key words and «Reaplicar» of one video (tab and video page). */
export function VideoSubtitlesPanel({
  videoId,
  showBurn = false,
}: {
  videoId: string;
  showBurn?: boolean;
}) {
  const queryClient = useQueryClient();
  const view = useVideoSubtitles(videoId);
  const list = useSubtitleStyles();
  const fonts = useSubtitleFonts();
  const actions = useSubtitleActions();
  const [draft, setDraft] = useState<{
    styleId: string | null;
    ranges: SubtitleRange[];
    burn: boolean | null;
  } | null>(null);
  const [renderId, setRenderId] = useState<string | null>(null);
  const [marks, setMarks] = useState<EmphasisMarks>({});
  const [windowFrom, setWindowFrom] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const data = view.data;
  const current =
    draft ?? (data ? { styleId: data.styleId, ranges: data.ranges, burn: data.burn } : null);
  const render = data?.renders.find(entry => entry.id === renderId) ?? data?.renders[0] ?? null;
  const srt = useQuery({
    queryKey: ['render-jobs', 'srt', render?.id ?? 'none'],
    enabled: Boolean(render),
    queryFn: async () => {
      const response = await fetch(renderArtifactUrl(render!.id, 'SUBTITLES'), {
        credentials: 'include',
      });
      if (!response.ok) throw new Error(`No se pudo leer el .srt (${response.status}).`);
      return response.text();
    },
  });
  // The word timings the video uses; the bare .srt only until they arrive.
  const timed = useQuery({
    queryKey: ['render-jobs', 'subtitle-cues', render?.id ?? 'none', srt.dataUpdatedAt],
    enabled: Boolean(render) && srt.data !== undefined,
    queryFn: () => getRenderSubtitleCues(render!.id),
  });
  const cues = useMemo(() => timed.data ?? cuesFromSrt(srt.data ?? ''), [timed.data, srt.data]);
  const styleMap = useMemo(() => {
    const map: Record<string, NonNullable<typeof data>['effectiveStyle']> = {};
    for (const style of list.data ?? []) map[style.id] = style.style;
    const chosen = current?.styleId ? map[current.styleId] : null;
    if (data) map[MAIN] = chosen ?? data.effectiveStyle;
    return map;
  }, [list.data, current?.styleId, data]);
  const format = formatOfTemplate(render?.templateId);
  const measure = usePreviewMeasurer();
  const preview = useMemo(
    () =>
      styleMap[MAIN] && cues.length > 0
        ? previewAss({
            styles: styleMap,
            mainStyleId: MAIN,
            format,
            cues,
            ranges: current?.ranges ?? [],
            emphasis: marks,
            userFonts: fonts.data?.user ?? [],
            measure,
          })
        : null,
    [styleMap, cues, format, current?.ranges, marks, fonts.data, measure],
  );
  const loop = cueWindow(cues, windowFrom);
  const fail = (error: Error) => setMessage(error.message);

  if (isMigrationPending(view.error)) return <Banner tone="warning">{MIGRATION_PENDING}</Banner>;
  if (view.isLoading) return <Skeleton variant="block" height="12rem" />;
  if (view.isError) return <Banner tone="error">{view.error.message}</Banner>;
  if (!data || !current) return null;

  const save = () =>
    actions.putVideo.mutate(
      { videoId, changes: current },
      { onError: fail, onSuccess: () => (setDraft(null), setMessage(COPY.saved)) },
    );
  const reapply = () =>
    actions.reapplyVideo.mutate(videoId, {
      onError: fail,
      onSuccess: result => setMessage(COPY.reapplied(result.queued)),
    });

  return (
    <div className={styles.controls}>
      {message && (
        <p className={styles.hint} role="status">
          {message}
        </p>
      )}
      {data.reapplying && <Banner tone="info">{COPY.reapplying}</Banner>}
      <div className={styles.split}>
        <div className={styles.editorPreview}>
          {preview ? (
            <SubtitlePreview
              ass={preview.ass}
              faces={preview.faces}
              format={format}
              fromMs={loop.fromMs}
              loopMs={loop.loopMs}
            />
          ) : (
            <p className={styles.hint}>{render ? '' : COPY.noRenders}</p>
          )}
        </div>
        <div className={styles.controls}>
          <section className={styles.panel}>
            <Select
              id={`video-subtitle-style-${videoId}`}
              label={COPY.main}
              value={current.styleId ?? ''}
              onChange={event => setDraft({ ...current, styleId: event.target.value || null })}
              options={[
                { value: '', label: COPY.follow },
                ...(list.data ?? []).map(style => ({ value: style.id, label: style.name })),
              ]}
            />
            {current.styleId && (
              <a href={`/app/subtitulos/estilos/${current.styleId}`}>{COPY.edit}</a>
            )}
            {showBurn && (
              <Select
                id={`video-subtitle-burn-${videoId}`}
                label={COPY.burn}
                value={current.burn === null ? '' : String(current.burn)}
                onChange={event =>
                  setDraft({
                    ...current,
                    burn: event.target.value === '' ? null : event.target.value === 'true',
                  })
                }
                options={[
                  { value: '', label: COPY.burnFollow },
                  { value: 'true', label: COPY.burnOn },
                  { value: 'false', label: COPY.burnOff },
                ]}
              />
            )}
            <div className={styles.row}>
              <Button size="sm" disabled={!draft || actions.putVideo.isPending} onClick={save}>
                {COPY.save}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={Boolean(draft) || data.reapplying || data.renders.length === 0}
                onClick={reapply}
              >
                {COPY.reapply}
              </Button>
            </div>
          </section>
          <SubtitleRangesEditor
            ranges={current.ranges}
            cueCount={cues.length}
            styles={list.data ?? []}
            onChange={ranges => setDraft({ ...current, ranges })}
          />
        </div>
      </div>
      {data.renders.length > 1 && (
        <Select
          id={`video-subtitle-render-${videoId}`}
          label={COPY.render}
          value={render?.id}
          onChange={event => setRenderId(event.target.value)}
          options={data.renders.map(entry => ({
            value: entry.id,
            label: `${formatLabel(entry.templateId ?? '')} · ${formatDateTime(entry.createdAt)}${entry.cutId ? ' · corte' : ''}`,
          }))}
        />
      )}
      {render && !render.hasBase && <p className={styles.hint}>{COPY.noBase}</p>}
      {render && cues.length > 0 && (
        <EmphasisEditor
          key={render.id}
          videoId={videoId}
          renderJobId={render.id}
          cues={cues}
          emphasisOn={Boolean(styleMap[MAIN]?.emphasis.enabled)}
          onMarks={setMarks}
          onShow={setWindowFrom}
          onMessage={setMessage}
        />
      )}
      {render && srt.data !== undefined && (
        <section className={styles.panel} aria-label={COPY.text}>
          <h3 className={styles.title}>{COPY.text}</h3>
          <SubtitleCuesEditor
            key={render.id}
            initialSrt={srt.data}
            onSave={async text => {
              try {
                await patchRenderSubtitles(render.id, text);
                queryClient.setQueryData(['render-jobs', 'srt', render.id], text);
                setMessage(COPY.textSaved);
              } catch (error) {
                fail(error as Error);
              }
            }}
            onReburn={async () => {
              try {
                await reburnRenderSubtitles(render.id);
                setMessage(COPY.reburned);
              } catch (error) {
                fail(error as Error);
              }
            }}
          />
        </section>
      )}
    </div>
  );
}
