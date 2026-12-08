'use client';

import Link from 'next/link';
import { Banner, SegmentedControl, Skeleton } from '@/common/ui';
import type {
  AnimationIntensity,
  AnimationMode,
  AnimationProviderId,
  SceneAnimation,
  VideoDetail,
} from '../api/videos.api';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import { useVideoSceneClips } from '../hooks/useVideo';
import { VideoRichAnimationDetails } from './VideoRichAnimationDetails';
import styles from '../styles/VideoWorkspace.module.css';

const AUTO = 'auto';

/** Mirrors `defaultAnimation` in the backend: AI with a video provider connected, local otherwise. */
export const defaultAnimationFor = (providers: readonly AnimationProviderId[]): SceneAnimation => ({
  mode: providers.length > 0 ? 'ai' : 'local',
  providerId: null,
  intensity: 'media',
});

/** Two clips are made at a time; each takes from 30 s to a few minutes. */
const MINUTES_PER_CLIP_PAIR = 2;

const PROVIDER_LABEL: Record<AnimationProviderId, string> = {
  grok: 'Grok Imagine Video',
  gemini: 'Gemini Omni',
  'open-gpu': 'GPU propia (Wan 2.2)',
};

const COPY = {
  title: 'Animación de escenas',
  hint: 'Cómo se mueven las imágenes de referencia de cada escena al renderizar.',
  mode: 'Modo',
  modes: {
    none: 'Fija',
    local: 'Dinámica local',
    ai: 'Con IA',
    rich: 'Escenas animadas',
  } satisfies Record<AnimationMode, string>,
  modeHint: {
    none: 'La imagen con un acercamiento suave, sin más movimiento.',
    local: 'Movimientos de cámara continuos entre escenas, con aceleración suave, viñeta y grano. Sin costo.',
    ai: 'Cada escena se convierte en uno o más planos animados (imagen a video) con tu llave; los planos largos continúan desde el último cuadro del anterior. Si un plano falla, ese tramo se mueve en modo local.',
    rich: 'Cada escena se dibuja según su tipo: gráficos animados, caricatura con lip-sync, pizarra, diagramas, video con IA o presentador. Herramientas open source; la voz se hace antes para que cada clip dure lo exacto.',
  } satisfies Record<AnimationMode, string>,
  intensity: 'Intensidad',
  intensities: { suave: 'Suave', media: 'Media', alta: 'Alta' } satisfies Record<AnimationIntensity, string>,
  provider: 'Proveedor',
  auto: 'Automático',
  noProvider:
    'Animar con IA usa tu llave de Grok (xAI) o Gemini. Mientras no la conectes, las escenas se moverán en modo local.',
  connectAction: 'Conectar proveedor',
  noStills: 'Ninguna escena tiene imagen todavía: ilústralas en Escenas para poder animarlas.',
  estimate: (count: number, minutes: number, provider: string) =>
    `${count} ${count === 1 ? 'escena se animará' : 'escenas se animarán'} con IA, unos ${minutes} min por formato la primera vez. Se cobra a tu cuenta de ${provider}.`,
  reused: (count: number) => `${count} ${count === 1 ? 'clip ya generado se reutiliza' : 'clips ya generados se reutilizan'} sin costo.`,
  capped: (max: number) =>
    `Máximo ${max} planos por render (las escenas largas usan varios); el resto se mueve en modo local.`,
  failed: (count: number) => `${count} ${count === 1 ? 'escena falló' : 'escenas fallaron'} la última vez y se volverán a intentar.`,
  loading: 'Revisando escenas y proveedores…',
};

function AiDetails({ video, animation }: { video: VideoDetail; animation: SceneAnimation }) {
  const sceneClips = useVideoSceneClips(video.id);
  if (sceneClips.isLoading) {
    return (
      <>
        <p className={styles.hint}>{COPY.loading}</p>
        <Skeleton variant="block" height="2.5rem" />
      </>
    );
  }
  const data = sceneClips.data;
  if (!data) return null;
  if (data.providers.length === 0) {
    return (
      <Banner tone="warning" action={<Link href="/app/ai">{COPY.connectAction}</Link>}>
        {COPY.noProvider}
      </Banner>
    );
  }
  if (data.stillCount === 0) return <p className={styles.hint}>{COPY.noStills}</p>;
  const provider =
    animation.providerId && data.providers.includes(animation.providerId) ? animation.providerId : data.providers[0];
  const planned = Math.min(data.stillCount, data.maxClips);
  const ready = data.clips.filter((clip) => clip.status === 'ready' && clip.providerId === provider).length;
  const failed = data.clips.filter((clip) => clip.status === 'failed').length;
  const toMake = Math.max(0, planned - ready);
  const minutes = Math.max(1, Math.ceil(toMake / 2) * MINUTES_PER_CLIP_PAIR);
  return (
    <>
      {toMake > 0 && <p className={styles.muted}>{COPY.estimate(toMake, minutes, PROVIDER_LABEL[provider])}</p>}
      {ready > 0 && <p className={styles.muted}>{COPY.reused(ready)}</p>}
      {data.stillCount > data.maxClips && <p className={styles.muted}>{COPY.capped(data.maxClips)}</p>}
      {failed > 0 && <p className={styles.muted}>{COPY.failed(failed)}</p>}
    </>
  );
}

function ProviderPicker({
  video,
  animation,
  onChange,
  disabled,
}: {
  video: VideoDetail;
  animation: SceneAnimation;
  onChange: (providerId: AnimationProviderId | null) => void;
  disabled: boolean;
}) {
  const sceneClips = useVideoSceneClips(video.id);
  const providers = sceneClips.data?.providers ?? [];
  if (providers.length < 2) return null;
  return (
    <SegmentedControl<string>
      label={COPY.provider}
      size="sm"
      disabled={disabled}
      value={animation.providerId ?? AUTO}
      onChange={(value) => onChange(value === AUTO ? null : (value as AnimationProviderId))}
      options={[
        { value: AUTO, label: COPY.auto },
        ...providers.map((id) => ({ value: id, label: PROVIDER_LABEL[id] })),
      ]}
    />
  );
}

/** Fixed still, eased local motion, or AI clips made from each scene's reference image. */
export function VideoAnimationCard({
  video,
  onEdit,
  disabled,
}: {
  video: VideoDetail;
  onEdit: (patch: VideoDraftPatch) => void;
  disabled: boolean;
}) {
  const sceneClips = useVideoSceneClips(video.id, video.animation === null);
  const animation = video.animation ?? defaultAnimationFor(sceneClips.data?.providers ?? []);
  const set = (patch: Partial<SceneAnimation>) => onEdit({ animation: { ...animation, ...patch } });

  return (
    <section className={styles.card} aria-labelledby="video-animation">
      <h2 id="video-animation" className={styles.sectionTitle}>
        {COPY.title}
      </h2>
      <p className={styles.hint}>{COPY.hint}</p>
      <SegmentedControl<AnimationMode>
        label={COPY.mode}
        size="sm"
        disabled={disabled}
        value={animation.mode}
        onChange={(mode) => set({ mode })}
        options={(Object.keys(COPY.modes) as AnimationMode[]).map((mode) => ({ value: mode, label: COPY.modes[mode] }))}
      />
      <p className={styles.muted}>{COPY.modeHint[animation.mode]}</p>
      {animation.mode !== 'none' && (
        <SegmentedControl<AnimationIntensity>
          label={COPY.intensity}
          size="sm"
          disabled={disabled}
          value={animation.intensity}
          onChange={(intensity) => set({ intensity })}
          options={(Object.keys(COPY.intensities) as AnimationIntensity[]).map((intensity) => ({
            value: intensity,
            label: COPY.intensities[intensity],
          }))}
        />
      )}
      {animation.mode === 'rich' && <VideoRichAnimationDetails video={video} disabled={disabled} />}
      {animation.mode === 'ai' && (
        <>
          <ProviderPicker video={video} animation={animation} onChange={(providerId) => set({ providerId })} disabled={disabled} />
          <AiDetails video={video} animation={animation} />
        </>
      )}
    </section>
  );
}
