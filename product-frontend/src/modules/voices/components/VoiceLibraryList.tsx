'use client';

import { useState } from 'react';
import { HiOutlineMicrophone, HiOutlineSparkles } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Input } from '@/common/ui';
import type { VoiceProfile } from '../api/voice-library.api';
import type { usePreviewAudio } from '../hooks/usePreviewAudio';
import { useVoiceLibraryActions } from '../hooks/useVoiceLibrary';
import { describeAdjustments, voiceOrigin } from '../lib/voiceOptions';
import styles from '../styles/VoiceLibrary.module.css';

const COPY = {
  title: 'Tus voces',
  description: 'Elígelas en el estudio, en presentadores, en tus pistas y en tu kit de marca.',
  empty: 'Todavía no guardas voces. Clona una o ajusta una del catálogo.',
  listen: 'Escuchar',
  adjust: 'Ajustar',
  rename: 'Renombrar',
  save: 'Guardar',
  cancel: 'Cancelar',
  remove: 'Borrar',
  confirm: '¿Borrar?',
  newName: 'Nuevo nombre',
  untouched: 'sin ajustes',
};

export interface VoiceLibraryListProps {
  profiles: readonly VoiceProfile[];
  previews: ReturnType<typeof usePreviewAudio>;
  onAdjust: (profile: VoiceProfile) => void;
  onRemoved: (id: string) => void;
}

function VoiceRow({ profile, previews, onAdjust, onRemoved }: Omit<VoiceLibraryListProps, 'profiles'> & { profile: VoiceProfile }) {
  const { update, remove } = useVoiceLibraryActions();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(profile.name);
  const [confirming, setConfirming] = useState(false);
  const owner = `row:${profile.id}`;
  const url = previews.urlFor(owner);
  const error = previews.errorFor(owner) ?? update.error?.message ?? remove.error?.message;

  const rename = () =>
    update.mutate({ id: profile.id, patch: { name: name.trim() } }, { onSuccess: () => setRenaming(false) });

  const subtitle = `${voiceOrigin(profile)} · ${describeAdjustments(profile) || COPY.untouched}`;
  return (
    <>
      <ActionRow
        prefix={profile.engine === 'clone' ? <HiOutlineMicrophone size={20} /> : <HiOutlineSparkles size={20} />}
        title={profile.name}
        subtitle={subtitle}
        suffix={
          <div className={styles.rowActions}>
            <Button size="sm" variant="secondary" loading={previews.isPending(owner)}
              onClick={() => void previews.play(owner, { voiceId: profile.ref })}>
              {COPY.listen}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onAdjust(profile)}>
              {COPY.adjust}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRenaming((value) => !value)}>
              {COPY.rename}
            </Button>
            <Button
              size="sm"
              variant={confirming ? 'danger' : 'ghost'}
              loading={remove.isPending}
              onClick={() => (confirming ? remove.mutate(profile.id, { onSuccess: () => onRemoved(profile.id) }) : setConfirming(true))}
              onBlur={() => setConfirming(false)}
            >
              {confirming ? COPY.confirm : COPY.remove}
            </Button>
          </div>
        }
      />
      {(renaming || url || error) && (
        <li className={styles.rowExtra}>
      {renaming && (
        <div className={styles.inlineEdit}>
          <Input label={COPY.newName} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
          <Button size="sm" disabled={name.trim().length < 2} loading={update.isPending} onClick={rename}>
            {COPY.save}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRenaming(false)}>
            {COPY.cancel}
          </Button>
        </div>
      )}
      {url && <audio className={styles.player} src={url} controls autoPlay />}
      {error && <p role="alert" className={styles.error}>{error}</p>}
        </li>
      )}
    </>
  );
}

/** Saved voices with preview, adjust, rename and delete. */
export function VoiceLibraryList({ profiles, previews, onAdjust, onRemoved }: VoiceLibraryListProps) {
  if (profiles.length === 0) return <p className={styles.hint}>{COPY.empty}</p>;
  return (
    <BoxedList title={COPY.title} description={COPY.description}>
      {profiles.map((profile) => (
        <VoiceRow key={profile.id} profile={profile} previews={previews} onAdjust={onAdjust} onRemoved={onRemoved} />
      ))}
    </BoxedList>
  );
}
