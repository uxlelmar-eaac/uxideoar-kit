'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { HiOutlineArrowUpTray, HiOutlinePhoto, HiOutlineSparkles } from 'react-icons/hi2';
import { Button, Input, SegmentedControl, Textarea } from '@/common/ui';
import { RangeField } from '@/modules/audio/components/RangeField';
import { uploadAsset } from '@/modules/assets/api/assets.api';
import { renderArtifactUrl, type RenderJob } from '@/modules/studio/api/render-jobs.api';
import SceneLiveMonitor from '@/modules/studio/components/SceneLiveMonitor';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import type { VideoCover, VideoDetail } from '../api/videos.api';
import { useVideoTimeline } from '../hooks/useVideo';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import { DEFAULT_COVER, MAX_COVER_TITLE_CHARS, assetContentUrl, formatMs } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { frameShapeOf } from './RenderJobCard';

type CoverSource = 'frame' | 'library' | 'ai';

const COPY = {
  preview: 'Portada',
  source: 'De dónde sale',
  frame: 'Un cuadro del video',
  library: 'Una imagen',
  ai: 'Generarla con IA',
  at: 'Momento',
  opening: 'Tarjeta de apertura',
  pick: 'Elige una imagen de tu biblioteca',
  noImages: 'Tu biblioteca no tiene imágenes todavía.',
  upload: 'Subir imagen',
  uploading: 'Subiendo…',
  prompt: 'Qué debe mostrar (opcional)',
  promptPlaceholder: 'Sin texto, la IA parte del título y del gancho del guion.',
  generate: 'Generar portada',
  generating: 'Generando…',
  title: 'Texto sobre la portada',
  titlePlaceholder: 'Ej. 5 datos del ajolote',
  clear: 'Quitar portada',
  hint: 'La portada es la miniatura del render (y el primer cuadro al publicar). Se aplica en el próximo render.',
  lastThumb: 'Miniatura del último render',
};

const sourceOf = (cover: VideoCover): CoverSource => (cover.assetId ? 'library' : 'frame');

/** Thumbnail of the video: a frame, a library image or a generated one, with an optional title. */
export function VideoCoverView({
  video,
  renders,
  onEdit,
  onGenerate,
  generating,
  onError,
  disabled,
}: {
  video: VideoDetail;
  renders: RenderJob[];
  onEdit: (patch: VideoDraftPatch) => void;
  onGenerate: (prompt?: string) => void;
  generating: boolean;
  onError: (error: Error) => void;
  disabled: boolean;
}) {
  const cover = video.cover ?? DEFAULT_COVER;
  const [source, setSource] = useState<CoverSource>(sourceOf(cover));
  const [prompt, setPrompt] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const timeline = useVideoTimeline(video.id, source === 'frame');
  const assets = useStudioAssets(source === 'library');
  const images = (assets.data ?? []).filter((asset) => asset.kind === 'IMAGE');
  const set = (patch: Partial<VideoCover>) => onEdit({ cover: { ...cover, ...patch } });
  const shape = frameShapeOf(video.formats[0] ?? 'explainer-horizontal');
  const lastThumb = renders.find((job) => job.status === 'SUCCEEDED' && job.artifacts.some((a) => a.kind === 'THUMBNAIL'));

  const durationMs = timeline.data?.durationMs ?? 0;
  const atMs = cover.atMs ?? 0;
  const scene = timeline.data?.scenes.find((entry) => atMs >= entry.startMs && atMs < entry.endMs) ?? timeline.data?.scenes[0];

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const asset = await uploadAsset(file);
      for (const queryKey of [['assets', 'list'], ['studio-library', 'assets']]) void queryClient.invalidateQueries({ queryKey });
      set({ assetId: asset.id, atMs: null });
    } catch (error) {
      onError(error as Error);
    } finally {
      setUploading(false);
    }
  };

  let preview: ReactNode;
  if (cover.assetId) {
    preview = <img alt="" src={assetContentUrl(cover.assetId)} />;
  } else if (source === 'frame' && scene) {
    preview = (
      <SceneLiveMonitor
        sceneText={scene.index === 0 ? video.title : scene.text}
        sceneIndex={scene.index}
        backgroundUrl={scene.backgroundId ? assetContentUrl(scene.backgroundId) : undefined}
        isPlaying={false}
        lookId={video.lookId ?? undefined}
        textPosition="hidden"
      />
    );
  } else if (lastThumb) {
    preview = <img alt={COPY.lastThumb} src={renderArtifactUrl(lastThumb.id, 'THUMBNAIL')} />;
  } else {
    preview = <HiOutlinePhoto aria-hidden />;
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-cover">
        <div className={styles.cardHead}>
          <h2 id="video-cover" className={styles.sectionTitle}>
            {COPY.preview}
          </h2>
          {video.cover && (
            <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onEdit({ cover: null })}>
              {COPY.clear}
            </Button>
          )}
        </div>
        <div className={styles.coverPreview} data-format={shape}>
          {preview}
          {cover.title && <p className={styles.coverTitle}>{cover.title}</p>}
        </div>
        <p className={styles.muted}>{COPY.hint}</p>
        <Input
          label={COPY.title}
          value={cover.title ?? ''}
          maxLength={MAX_COVER_TITLE_CHARS}
          placeholder={COPY.titlePlaceholder}
          disabled={disabled}
          onChange={(event) => set({ title: event.target.value || null })}
        />
      </section>

      <section className={styles.card} aria-label={COPY.source}>
        <SegmentedControl<CoverSource>
          label={COPY.source}
          size="sm"
          value={source}
          disabled={disabled}
          onChange={(next) => {
            setSource(next);
            if (next === 'frame') set({ assetId: null });
          }}
          options={[
            { value: 'frame', label: COPY.frame },
            { value: 'library', label: COPY.library },
            { value: 'ai', label: COPY.ai },
          ]}
        />

        {source === 'frame' && durationMs > 0 && (
          <RangeField
            label={COPY.at}
            value={atMs}
            min={0}
            max={durationMs}
            step={100}
            format={(value) => (cover.atMs === null ? COPY.opening : formatMs(value))}
            onChange={(value) => set({ atMs: Math.round(value), assetId: null })}
            disabled={disabled}
          />
        )}

        {source === 'library' && (
          <>
            <div className={styles.row}>
              <span className={styles.hint}>{COPY.pick}</span>
              <span className={styles.grow} />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void upload(file);
                }}
              />
              <Button
                size="sm"
                variant="secondary"
                iconStart={<HiOutlineArrowUpTray />}
                loading={uploading}
                loadingLabel={COPY.uploading}
                disabled={disabled}
                onClick={() => fileRef.current?.click()}
              >
                {COPY.upload}
              </Button>
            </div>
            {assets.isSuccess && images.length === 0 && <p className={styles.muted}>{COPY.noImages}</p>}
            <ul className={styles.imagePicker}>
              {images.map((image) => (
                <li key={image.id}>
                  <Button
                    variant="ghost"
                    className={styles.imageOption}
                    aria-pressed={cover.assetId === image.id}
                    aria-label={image.name}
                    disabled={disabled}
                    onClick={() => set({ assetId: image.id, atMs: null })}
                  >
                    <img alt="" src={image.url} loading="lazy" />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}

        {source === 'ai' && (
          <>
            <Textarea
              label={COPY.prompt}
              value={prompt}
              rows={3}
              maxLength={600}
              placeholder={COPY.promptPlaceholder}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <div className={styles.row}>
              <Button
                iconStart={<HiOutlineSparkles />}
                loading={generating}
                loadingLabel={COPY.generating}
                disabled={disabled}
                onClick={() => onGenerate(prompt.trim() || undefined)}
              >
                {COPY.generate}
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
