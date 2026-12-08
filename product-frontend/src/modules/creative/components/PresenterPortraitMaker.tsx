'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, SegmentedControl, Select, Textarea } from '@/common/ui';
import { avatarShotUrl } from '@/modules/avatars/api/avatars.api';
import { useAvatarList } from '@/modules/avatars/hooks/useAvatars';
import { formatUsd, ROUTE_LABEL } from '@/modules/avatars/lib/avatarLabels';
import { generatePresenterPortrait, portraitFromAvatarShot } from '../api/creative.api';
import avatarStyles from '@/modules/avatars/styles/Avatars.module.css';
import styles from '../styles/Creative.module.css';

type Mode = 'generate' | 'avatar';

const COPY = {
  mode: 'Retrato nuevo',
  generate: 'Generar con IA',
  avatar: 'Usar toma de un avatar',
  description: 'Cómo es el presentador',
  descriptionHint:
    'Edad, rasgos, ropa y estilo. Sale de frente, en busto y con fondo transparente.',
  style: 'Estilo',
  anyStyle: 'Sin estilo fijo',
  run: 'Generar retrato',
  running: 'Generando…',
  pickAvatar: 'Avatar',
  noAvatars: 'Aún no tienes tomas aprobadas en Avatares.',
  shots: 'Elige una toma aprobada: se copia a tu biblioteca y no queda ligada al avatar.',
  done: (usd: string, route: string, transparent: boolean) =>
    `Retrato listo (${usd} con ${route})${transparent ? '' : '; el motor de recorte estaba apagado y conserva el fondo'}.`,
  copied: 'Toma copiada como retrato.',
};

const STYLES = [
  ['photo', 'Foto'],
  ['flat-illustration', 'Ilustración plana'],
  ['cartoon-3d', '3D'],
  ['anime', 'Anime'],
  ['comic', 'Cómic'],
  ['clay', 'Plastilina'],
  ['watercolor', 'Acuarela'],
  ['pixel-art', 'Pixel art'],
] as const;

/** Portrait without uploading a photo: generated or copied from an avatar (AV-6.1, AV-6.2). */
export default function PresenterPortraitMaker({
  onPicked,
}: {
  onPicked: (assetId: number) => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('generate');
  const [description, setDescription] = useState('');
  const [stylePreset, setStylePreset] = useState('');
  const [avatarId, setAvatarId] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const avatars = useAvatarList();
  const withShots = (avatars.data ?? []).filter(avatar => avatar.counts.approved > 0);
  const avatar = withShots.find(entry => entry.id === avatarId) ?? withShots[0];
  const picked = (id: number, message: string) => {
    void queryClient.invalidateQueries({ queryKey: ['studio-library', 'assets'] });
    setNote(message);
    onPicked(id);
  };
  const generate = useMutation({
    mutationFn: () =>
      generatePresenterPortrait({ description, ...(stylePreset ? { stylePreset } : {}) }),
    onSuccess: result =>
      picked(
        result.asset.id,
        COPY.done(
          formatUsd(result.costUsd),
          ROUTE_LABEL[result.routeId] ?? result.routeId,
          result.transparent,
        ),
      ),
    onError: (error: Error) => setNote(error.message),
  });
  const copy = useMutation({
    mutationFn: (shotId: string) => portraitFromAvatarShot(avatar!.id, shotId),
    onSuccess: asset => picked(asset.id, COPY.copied),
    onError: (error: Error) => setNote(error.message),
  });

  return (
    <div className={styles.fields}>
      <SegmentedControl<Mode>
        label={COPY.mode}
        size="sm"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'generate', label: COPY.generate },
          { value: 'avatar', label: COPY.avatar },
        ]}
      />
      {mode === 'generate' ? (
        <>
          <Textarea
            label={COPY.description}
            hint={COPY.descriptionHint}
            value={description}
            maxLength={2000}
            onChange={event => setDescription(event.target.value)}
          />
          <Select
            label={COPY.style}
            value={stylePreset}
            onChange={event => setStylePreset(event.target.value)}
            options={[
              { value: '', label: COPY.anyStyle },
              ...STYLES.map(([value, label]) => ({ value, label })),
            ]}
          />
          <div className={styles.row}>
            <Button
              size="sm"
              variant="secondary"
              loading={generate.isPending}
              loadingLabel={COPY.running}
              disabled={description.trim().length < 3}
              onClick={() => generate.mutate()}
            >
              {COPY.run}
            </Button>
          </div>
        </>
      ) : withShots.length === 0 ? (
        <p className={styles.muted}>{COPY.noAvatars}</p>
      ) : (
        <>
          <Select
            label={COPY.pickAvatar}
            value={avatar?.id ?? ''}
            onChange={event => setAvatarId(event.target.value)}
            options={withShots.map(entry => ({ value: entry.id, label: entry.name }))}
          />
          <p className={styles.muted}>{COPY.shots}</p>
          <div className={styles.shotPicker}>
            {(avatar?.shots ?? [])
              .filter(
                shot =>
                  shot.status === 'approved' && shot.hasImage && !shot.slot.startsWith('mouth_'),
              )
              .map(shot => (
                <Button
                  key={shot.id}
                  variant="ghost"
                  className={avatarStyles.checker}
                  aria-label={shot.label}
                  disabled={copy.isPending}
                  onClick={() => copy.mutate(shot.id)}
                >
                  <img
                    alt=""
                    src={avatarShotUrl(avatar!.id, shot.id, shot.updatedAt)}
                    loading="lazy"
                  />
                </Button>
              ))}
          </div>
        </>
      )}
      {note && (
        <p className={styles.muted} role="status">
          {note}
        </p>
      )}
    </div>
  );
}
