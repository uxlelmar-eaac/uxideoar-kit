'use client';

import { Button, Chip, ChipGroup, SegmentedControl, Skeleton } from '@/common/ui';
import { RangeField } from '@/modules/audio/components/RangeField';
import type { RenderTemplate } from '@/modules/studio/api/render-jobs.api';
import { useRenderTemplatesQuery } from '@/modules/studio/hooks/useRenderJobs';
import type { VideoDetail, VideoQuality } from '../api/videos.api';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import {
  CRF_PRESETS,
  DEFAULT_QUALITY,
  QUALITY_CRF_MAX,
  QUALITY_CRF_MIN,
  QUALITY_FPS,
  QUALITY_HEIGHTS,
  formatLabel,
} from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';

const ORIGINAL = 'orig';

const COPY = {
  formats: 'Formatos',
  formatsHint: 'Cada formato elegido sale como un render propio al pulsar Renderizar.',
  needOne: 'Elige al menos un formato.',
  quality: 'Calidad',
  height: 'Resolución',
  original: 'De la plantilla',
  fps: 'Cuadros por segundo',
  crf: 'Compresión',
  crfHint: 'Menos es más nítido y pesado; más es más ligero.',
  presets: 'Calidad rápida',
  output: (sizes: string) => `Salida: ${sizes}`,
  loading: 'Cargando formatos…',
};

const evenSize = (value: number) => Math.round(value / 2) * 2;

/** Short side set to the chosen height, as the server's `outputSize` does. */
export function outputSizeOf(template: RenderTemplate, quality: VideoQuality): string {
  const { width, height } = template.frame;
  if (!quality.height) return `${width}×${height}`;
  const short = Math.min(width, height);
  const factor = quality.height / short;
  return `${evenSize(width * factor)}×${evenSize(height * factor)}`;
}

function FrameShape({ template }: { template: RenderTemplate }) {
  return (
    <span
      aria-hidden
      className={styles.frameShape}
      style={{ aspectRatio: `${template.frame.width} / ${template.frame.height}`, width: template.frame.width >= template.frame.height ? '4rem' : '2.25rem' }}
    />
  );
}

/** Which formats the video renders to, and how sharp, smooth and heavy each file is. */
export function VideoFormatsView({
  video,
  onEdit,
  disabled,
}: {
  video: VideoDetail;
  onEdit: (patch: VideoDraftPatch) => void;
  disabled: boolean;
}) {
  const templates = useRenderTemplatesQuery();
  const quality = video.quality ?? DEFAULT_QUALITY;
  const setQuality = (patch: Partial<VideoQuality>) => onEdit({ quality: { ...quality, ...patch } });
  const toggle = (id: string) => {
    const next = video.formats.includes(id) ? video.formats.filter((format) => format !== id) : [...video.formats, id];
    onEdit({ formats: next });
  };
  const chosen = (templates.data ?? []).filter((template) => video.formats.includes(template.id));

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-formats">
        <h2 id="video-formats" className={styles.sectionTitle}>
          {COPY.formats}
        </h2>
        <p className={styles.hint}>{COPY.formatsHint}</p>
        {templates.isLoading && <Skeleton variant="block" height="7rem" />}
        <ul className={styles.formatGrid}>
          {(templates.data ?? []).map((template) => (
            <li key={template.id}>
              <Button
                variant="ghost"
                className={styles.formatOption}
                aria-pressed={video.formats.includes(template.id)}
                disabled={disabled}
                onClick={() => toggle(template.id)}
              >
                <FrameShape template={template} />
                <span className={styles.formatName}>{formatLabel(template.id)}</span>
                <span className={styles.muted}>{template.name}</span>
                <span className={styles.muted}>{outputSizeOf(template, quality)}</span>
              </Button>
            </li>
          ))}
        </ul>
        {video.formats.length === 0 && <p className={styles.error}>{COPY.needOne}</p>}
      </section>

      <section className={styles.card} aria-labelledby="video-quality">
        <h2 id="video-quality" className={styles.sectionTitle}>
          {COPY.quality}
        </h2>
        <ChipGroup label={COPY.presets}>
          {CRF_PRESETS.map((preset) => (
            <Chip
              key={preset.crf}
              selected={quality.crf === preset.crf}
              disabled={disabled}
              onClick={() => setQuality({ crf: preset.crf })}
            >
              {preset.label}
            </Chip>
          ))}
        </ChipGroup>
        <SegmentedControl<string>
          label={COPY.height}
          size="sm"
          disabled={disabled}
          value={quality.height ? String(quality.height) : ORIGINAL}
          onChange={(value) => setQuality({ height: value === ORIGINAL ? null : Number(value) })}
          options={[
            { value: ORIGINAL, label: COPY.original },
            ...QUALITY_HEIGHTS.map((height) => ({ value: String(height), label: `${height}p` })),
          ]}
        />
        <SegmentedControl<string>
          label={COPY.fps}
          size="sm"
          disabled={disabled}
          value={String(quality.fps)}
          onChange={(value) => setQuality({ fps: Number(value) })}
          options={QUALITY_FPS.map((fps) => ({ value: String(fps), label: `${fps} fps` }))}
        />
        <RangeField
          label={COPY.crf}
          hint={COPY.crfHint}
          value={quality.crf}
          min={QUALITY_CRF_MIN}
          max={QUALITY_CRF_MAX}
          step={1}
          format={(value) => `CRF ${value}`}
          onChange={(crf) => setQuality({ crf })}
          disabled={disabled}
        />
        {chosen.length > 0 && (
          <p className={styles.muted}>
            {COPY.output(chosen.map((template) => `${formatLabel(template.id)} ${outputSizeOf(template, quality)}`).join(' · '))}
          </p>
        )}
      </section>
    </div>
  );
}
