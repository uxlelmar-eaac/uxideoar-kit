import Link from 'next/link';
import { Button } from '@/common/ui';
import { LinkedVideoCard } from '@/modules/video/components/LinkedVideoCard';
import { VIDEO_LIST_HREF } from '@/modules/video/lib/videoLabels';
import { researchSourceLabel, type ResearchSource } from '../../lib/researchSource';
import { filledScenes } from '../../lib/studioScene';
import type { StudioSectionId } from '../../lib/studioSections';
import FormatRail from '../FormatRail';
import { RENDER_LOOKS } from '../LookPicker';
import TopicBatch from '../TopicBatch';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import styles from '../../styles/StudioProject.module.css';
import type { StudioSectionProps } from './studioSectionTypes';

const COPY = {
  summary: 'Esto es lo que lleva el video',
  edit: 'Editar',
  missing: 'Falta',
  noVoice: 'Sin voz',
  ownNarration: 'Narración propia',
  noMusic: 'Sin música',
  batch: 'Varios videos a la vez',
  ready: 'El video está listo. Descárgalo, corta clips o prepara la publicación en el taller de videos.',
  openWorkshop: 'Abrir el taller de videos',
  quick: 'Modo rápido',
  quickHint: 'Formato y resumen para renderizar desde el proyecto sin pasar por el taller.',
};

export type VideoSectionProps = StudioSectionProps & {
  researchSource: ResearchSource;
  onOpenSection: (id: StudioSectionId) => void;
};

const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Video: what the render will use from every section, the format and the finished file. */
export default function VideoSection(props: VideoSectionProps) {
  const voices = useNarrationVoices();
  const filled = filledScenes(props.scenes);
  const scriptSummary =
    props.scenes !== null
      ? `${filled.length} escena(s)`
      : props.scriptText.trim()
        ? `${countWords(props.scriptText)} palabras`
        : `${COPY.missing}: se escribe al generar`;
  const voiceSummary = !props.voiceEnabled
    ? COPY.noVoice
    : props.narrationAssetId !== null
      ? COPY.ownNarration
      : voices.labelOf(props.voiceId);
  const music = props.musicOptions.find(asset => asset.id === props.musicAssetId);
  const paintedScenes = filled.filter(scene => scene.backgroundId !== null).length;
  const look = RENDER_LOOKS.find(item => item.id === props.lookId)?.label ?? props.lookId;

  const rows: { label: string; value: string; section: StudioSectionId }[] = [
    { label: 'Investigación', value: researchSourceLabel(props.researchSource), section: 'script' },
    { label: 'Guion', value: scriptSummary, section: 'script' },
    { label: 'Voz', value: voiceSummary, section: 'sound' },
    { label: 'Música', value: music?.name ?? COPY.noMusic, section: 'sound' },
    {
      label: 'Escenas',
      value: `Look ${look} · ${paintedScenes} con fondo propio`,
      section: 'scenes',
    },
  ];

  const quick = (
    <>
      <section aria-label={COPY.summary}>
        <p className={styles.sideTitle}>{COPY.summary}</p>
        <dl className={styles.summaryList}>
          {rows.map(row => (
            <div className={styles.summaryRow} key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
              <Button variant="ghost" size="sm" onClick={() => props.onOpenSection(row.section)}>
                {`${COPY.edit} ${row.label.toLowerCase()}`}
              </Button>
            </div>
          ))}
        </dl>
      </section>
      <FormatRail formatId={props.formatId} onChange={props.onFormatChange} />
      <details className={styles.batchBox}>
        <summary>{COPY.batch}</summary>
        <TopicBatch disabled={props.isBusy} onCreate={props.onBatchCreate} />
      </details>
    </>
  );

  if (!props.projectId) {
    return (
      <>
        {props.hasFinishedVideo && (
          <div className={styles.delivery}>
            <p>{COPY.ready}</p>
            <Link className={styles.deliveryLink} href={VIDEO_LIST_HREF}>
              {COPY.openWorkshop}
            </Link>
          </div>
        )}
        {quick}
      </>
    );
  }

  return (
    <>
      <LinkedVideoCard projectId={props.projectId} />
      <details className={styles.batchBox}>
        <summary>{COPY.quick}</summary>
        <p className={styles.sideTitle}>{COPY.quickHint}</p>
        {quick}
      </details>
    </>
  );
}
