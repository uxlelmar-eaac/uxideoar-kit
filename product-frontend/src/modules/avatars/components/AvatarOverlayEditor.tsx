'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HiOutlineArrowDownTray, HiOutlineSparkles, HiOutlineXMark } from 'react-icons/hi2';
import { Banner, Button, SegmentedControl, Select, StatusBadge, Switch } from '@/common/ui';
import { RangeField } from '@/modules/audio/components/RangeField';
import { renderArtifactUrl, type RenderJob } from '@/modules/studio/api/render-jobs.api';
import {
  applyAvatarOverlay,
  overlayOriginalUrl,
  removeAvatarOverlay,
  type OverlayPlacement,
  type OverlaySegment,
} from '../api/avatarOverlay.api';
import { avatarShotUrl, type Avatar } from '../api/avatars.api';
import { overlayKeys, useAvatarOverlay, useMouthTrack } from '../hooks/useAvatarOverlay';
import { useAvatarList } from '../hooks/useAvatars';
import { planFrames, TALK_ANGLES, tidySegments } from '../lib/stopMotion';
import styles from '../styles/AvatarOverlay.module.css';
import { AvatarGuide } from './AvatarGuide';
import { AvatarOverlayPreview } from './AvatarOverlayPreview';
import { AvatarSegmentsTimeline } from './AvatarSegmentsTimeline';

const COPY = {
  avatar: 'Avatar',
  noAvatars: 'Aún no tienes avatares listos (frontal y las seis bocas aprobadas).',
  createAvatar: 'Crear un avatar',
  placement: 'Posición',
  scale: 'Tamaño',
  jitter: 'Temblor de stop motion',
  jitterHint: '±1 px por cuadro para que se sienta hecho a mano.',
  apply: 'Aplicar al video',
  update: 'Volver a aplicar',
  remove: 'Quitar la capa',
  original: 'Descargar sin avatar',
  loadingTrack: 'Leyendo la voz del video…',
  applying: 'Componiendo el avatar sobre el video…',
  applied: 'Capa aplicada: el video principal ya lleva el avatar.',
  removed: 'Capa quitada: el video vuelve a ser el original.',
  pending: 'La capa se aplicará en cuanto termine el render.',
  failed: (reason: string | null) => `No se pudo aplicar la capa${reason ? `: ${reason}` : '.'}`,
  order:
    'Si cambias los subtítulos del render, quedan debajo del avatar y la capa se vuelve a aplicar sola.',
  status: {
    pending: 'En espera',
    applying: 'Aplicando',
    applied: 'Aplicada',
    failed: 'Falló',
    removed: 'Quitada',
  },
};

const PLACEMENTS: Array<{ value: OverlayPlacement; label: string }> = [
  { value: 'corner-br', label: 'Esquina der.' },
  { value: 'corner-bl', label: 'Esquina izq.' },
  { value: 'pip', label: 'Recuadro' },
  { value: 'lower-third', label: 'Tercio inferior' },
  { value: 'full', label: 'Completa' },
];

const STATUS_TONE: Record<string, string> = {
  pending: 'queued',
  applying: 'running',
  applied: 'done',
  failed: 'failed',
  removed: 'cancelled',
};

const approvedOf = (avatar: Avatar | undefined) =>
  (avatar?.shots ?? []).filter(shot => shot.status === 'approved' && shot.hasImage);

/** Avatar layer of one finished render: preview, segments, apply and remove (AV-4.4 to AV-4.6). */
export function AvatarOverlayEditor({
  job,
  onDone,
  onError,
}: {
  job: RenderJob;
  onDone: (message: string) => void;
  onError: (error: Error) => void;
}) {
  const queryClient = useQueryClient();
  const overlay = useAvatarOverlay(job.id);
  const track = useMouthTrack(job.id);
  const avatars = useAvatarList();
  const ready = useMemo(() => (avatars.data ?? []).filter(avatar => avatar.ready), [avatars.data]);
  const [avatarId, setAvatarId] = useState('');
  const [placement, setPlacement] = useState<OverlayPlacement>('corner-br');
  const [scale, setScale] = useState(1);
  const [jitter, setJitter] = useState(true);
  const [segments, setSegments] = useState<OverlaySegment[]>([]);
  const [time, setTime] = useState(0);
  const [seekTo, setSeekTo] = useState<number | null>(null);
  const saved = overlay.data;

  useEffect(() => {
    if (!saved) return;
    setAvatarId(current => current || saved.avatarId || '');
    setPlacement(saved.placement);
    setScale(saved.scale);
    setJitter(saved.jitter);
    setSegments(saved.segments);
  }, [saved?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- load the saved layer once

  const avatar = ready.find(entry => entry.id === avatarId) ?? ready[0];
  const shots = approvedOf(avatar);
  const shotUrls = useMemo(
    () =>
      new Map(shots.map(shot => [shot.slot, avatarShotUrl(avatar!.id, shot.id, shot.updatedAt)])),
    [avatar, shots],
  );
  const poses = shots.filter(
    shot => !shot.slot.startsWith('mouth_') && !shot.slot.startsWith('blink_'),
  );
  const angles = shots.filter(shot => TALK_ANGLES.includes(shot.slot));
  const duration = track.data?.duration ?? 0;
  const tidy = useMemo(() => tidySegments(segments, duration), [segments, duration]);
  const frames = useMemo(
    () =>
      planFrames({
        duration,
        visemes: track.data?.visemes ?? [],
        approved: new Set(shotUrls.keys()),
        segments: tidy,
      }),
    [duration, track.data, shotUrls, tidy],
  );
  const onTime = useCallback((seconds: number) => setTime(seconds), []);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: overlayKeys.one(job.id) });

  const apply = useMutation({
    mutationFn: () =>
      applyAvatarOverlay(job.id, {
        avatarId: avatar!.id,
        placement,
        scale,
        jitter,
        segments: tidy,
      }),
    onSuccess: view => {
      queryClient.setQueryData(overlayKeys.one(job.id), view);
      onDone(COPY.applying);
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => removeAvatarOverlay(job.id),
    onSuccess: () => {
      refresh();
      onDone(COPY.removed);
    },
    onError,
  });

  const status = saved?.status;
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current === 'applying' && status === 'applied') onDone(COPY.applied);
    previous.current = status;
  }, [status, onDone]);
  const working = status === 'applying' || status === 'pending' || apply.isPending;
  const videoUrl = saved?.hasOriginal
    ? overlayOriginalUrl(job.id)
    : renderArtifactUrl(job.id, 'VIDEO');

  if (avatars.isSuccess && ready.length === 0)
    return (
      <Banner
        tone="info"
        action={
          <Button size="sm" variant="secondary" asChild>
            <Link href="/app/avatares">{COPY.createAvatar}</Link>
          </Button>
        }
      >
        {COPY.noAvatars}
      </Banner>
    );

  return (
    <div className={styles.editor}>
      {status && (
        <div className={styles.actions}>
          <StatusBadge status={STATUS_TONE[status] ?? 'pending'} label={COPY.status[status]} />
        </div>
      )}
      {status === 'failed' && (
        <Banner tone="error">{COPY.failed(saved?.failureReason ?? null)}</Banner>
      )}
      {status === 'pending' && <Banner tone="info">{COPY.pending}</Banner>}
      {status === 'applying' && <Banner tone="info">{COPY.applying}</Banner>}
      <div className={styles.controls}>
        <Select
          label={COPY.avatar}
          value={avatar?.id ?? ''}
          onChange={event => setAvatarId(event.target.value)}
          options={ready.map(entry => ({ value: entry.id, label: entry.name }))}
          disabled={working}
        />
        <SegmentedControl<OverlayPlacement>
          label={COPY.placement}
          size="sm"
          value={placement}
          onChange={setPlacement}
          options={PLACEMENTS}
          disabled={working}
        />
        <RangeField
          label={COPY.scale}
          value={scale}
          min={0.4}
          max={2}
          step={0.05}
          format={value => `${Math.round(value * 100)} %`}
          onChange={setScale}
          disabled={working}
        />
        <Switch
          label={COPY.jitter}
          description={COPY.jitterHint}
          checked={jitter}
          disabled={working}
          onChange={event => setJitter(event.target.checked)}
        />
      </div>
      {track.isLoading && <p className={styles.hint}>{COPY.loadingTrack}</p>}
      {track.isError && <Banner tone="error">{track.error.message}</Banner>}
      {track.data && avatar && (
        <>
          <AvatarOverlayPreview
            videoUrl={videoUrl}
            frames={frames}
            shotUrls={shotUrls}
            placement={placement}
            scale={scale}
            jitter={jitter}
            seekTo={seekTo}
            onTime={onTime}
          />
          <AvatarSegmentsTimeline
            duration={duration}
            peaks={track.data.peaks}
            segments={segments}
            poses={poses.map(({ slot, label }) => ({ slot, label }))}
            angles={angles.map(({ slot, label }) => ({ slot, label }))}
            time={time}
            onSeek={seconds => setSeekTo(seconds + Math.random() * 1e-6)}
            onChange={setSegments}
            disabled={working}
          />
        </>
      )}
      <AvatarGuide topic="segments" />
      <p className={styles.hint}>{COPY.order}</p>
      <div className={styles.actions}>
        <Button
          iconStart={<HiOutlineSparkles />}
          onClick={() => apply.mutate()}
          loading={working}
          disabled={!avatar || !track.data || working}
        >
          {status === 'applied' ? COPY.update : COPY.apply}
        </Button>
        {saved?.hasOriginal && (
          <>
            <Button
              variant="secondary"
              iconStart={<HiOutlineXMark />}
              onClick={() => remove.mutate()}
              loading={remove.isPending}
              disabled={working}
            >
              {COPY.remove}
            </Button>
            <Button variant="ghost" iconStart={<HiOutlineArrowDownTray />} asChild>
              <a href={overlayOriginalUrl(job.id)} download>
                {COPY.original}
              </a>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
