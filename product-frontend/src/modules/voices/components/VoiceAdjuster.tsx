'use client';

import { useState } from 'react';
import { Button, Input, Select, Textarea } from '@/common/ui';
import { RangeField } from '@/modules/audio/components/RangeField';
import { NEUTRAL_ADJUSTMENTS, type VoiceAdjustments, type VoiceProfile } from '../api/voice-library.api';
import { useVoiceLibraryActions } from '../hooks/useVoiceLibrary';
import type { usePreviewAudio } from '../hooks/usePreviewAudio';
import { narrationVoiceOptions, voiceOrigin } from '../lib/voiceOptions';
import styles from '../styles/VoiceLibrary.module.css';

export const DEFAULT_TEST_PHRASE = 'Hola, esta es mi voz. Así sonará la narración de tus videos.';
const OWNER = 'adjuster';

const COPY = {
  newTitle: 'Ajustar una voz',
  editTitle: (name: string) => `Ajustar «${name}»`,
  source: 'Voz de partida',
  pitch: 'Tono',
  speed: 'Velocidad',
  timbre: 'Timbre',
  pitchHint: 'A la izquierda, más grave; a la derecha, más aguda.',
  speedHint: 'Cambia el ritmo sin cambiar el tono.',
  timbreHint: 'Cuerpo de la voz: más profundo a la izquierda, más ligero a la derecha.',
  phrase: 'Frase de prueba',
  listen: 'Escuchar',
  listening: 'Generando prueba…',
  reset: 'Restablecer',
  name: 'Nombre en tu biblioteca',
  namePlaceholder: 'Ej. Narrador grave',
  save: 'Guardar en mi biblioteca',
  saveChanges: 'Guardar cambios',
  saveCopy: 'Guardar como nueva',
  slowHint:
    'Las voces clonadas se generan en tu equipo: la primera prueba de cada frase puede tardar cerca de un minuto en CPU. Después, mover los controles es casi inmediato.',
  needName: 'Ponle un nombre de al menos 2 letras.',
};

const pitchLabel = (value: number) =>
  value === 0 ? 'original' : `${value > 0 ? '+' : ''}${value} st · ${value < 0 ? 'más grave' : 'más aguda'}`;
const speedLabel = (value: number) =>
  value === 1 ? 'original' : `${value.toFixed(2)}× · ${value > 1 ? 'más rápida' : 'más lenta'}`;
const timbreLabel = (value: number) =>
  value === 0 ? 'original' : `${value > 0 ? '+' : ''}${value} · ${value < 0 ? 'más profundo' : 'más ligero'}`;

const pickAdjustments = (profile?: VoiceProfile): VoiceAdjustments =>
  profile
    ? { pitchSemitones: profile.pitchSemitones, speed: profile.speed, timbreSemitones: profile.timbreSemitones }
    : NEUTRAL_ADJUSTMENTS;

export interface VoiceAdjusterProps {
  /** The saved voice being edited; without it the user starts from any voice and saves a new one. */
  profile?: VoiceProfile;
  library: readonly VoiceProfile[];
  previews: ReturnType<typeof usePreviewAudio>;
  onSaved: (profile: VoiceProfile) => void;
}

/** Pitch, speed and timbre sliders with a live test phrase, then save to the library. */
export function VoiceAdjuster({ profile, library, previews, onSaved }: VoiceAdjusterProps) {
  const actions = useVoiceLibraryActions();
  const [sourceId, setSourceId] = useState<string>(profile?.ref ?? 'es-MX-JorgeNeural');
  const [adjustments, setAdjustments] = useState<VoiceAdjustments>(pickAdjustments(profile));
  const [name, setName] = useState(profile?.name ?? '');
  const [phrase, setPhrase] = useState(DEFAULT_TEST_PHRASE);
  const [nameError, setNameError] = useState<string | null>(null);

  const set = (patch: Partial<VoiceAdjustments>) => setAdjustments((current) => ({ ...current, ...patch }));
  const source = library.find((item) => item.ref === sourceId);
  const cloned = source?.engine === 'clone';
  const audioUrl = previews.urlFor(OWNER);
  const previewError = previews.errorFor(OWNER);
  const saveError = actions.create.error ?? actions.update.error;

  const validName = () => {
    if (name.trim().length >= 2) return name.trim();
    setNameError(COPY.needName);
    return null;
  };

  const finish = (saved: VoiceProfile) => onSaved(saved);

  const saveNew = () => {
    const trimmed = validName();
    if (!trimmed) return;
    actions.create.mutate({ name: trimmed, fromVoiceId: sourceId, ...adjustments }, { onSuccess: finish });
  };

  const saveChanges = () => {
    const trimmed = validName();
    if (!trimmed || !profile) return;
    actions.update.mutate({ id: profile.id, patch: { name: trimmed, ...adjustments } }, { onSuccess: finish });
  };

  return (
    <section className={styles.card} aria-labelledby="voice-adjuster">
      <h2 id="voice-adjuster" className={styles.cardTitle}>
        {profile ? COPY.editTitle(profile.name) : COPY.newTitle}
      </h2>
      {profile ? (
        <p className={styles.hint}>{voiceOrigin(profile)}</p>
      ) : (
        <Select
          label={COPY.source}
          value={sourceId}
          onChange={(event) => setSourceId(event.target.value)}
          options={narrationVoiceOptions(library)}
        />
      )}
      <div className={styles.sliders}>
        <RangeField label={COPY.pitch} min={-12} max={12} step={1} value={adjustments.pitchSemitones}
          format={pitchLabel} hint={COPY.pitchHint} onChange={(value) => set({ pitchSemitones: value })} />
        <RangeField label={COPY.speed} min={0.5} max={2} step={0.05} value={adjustments.speed}
          format={speedLabel} hint={COPY.speedHint} onChange={(value) => set({ speed: Math.round(value * 100) / 100 })} />
        <RangeField label={COPY.timbre} min={-6} max={6} step={1} value={adjustments.timbreSemitones}
          format={timbreLabel} hint={COPY.timbreHint} onChange={(value) => set({ timbreSemitones: value })} />
      </div>
      <Textarea label={COPY.phrase} value={phrase} maxLength={300} rows={2} onChange={(event) => setPhrase(event.target.value)} />
      {(cloned || profile?.engine === 'clone') && <p className={styles.hint}>{COPY.slowHint}</p>}
      <div className={styles.row}>
        <Button
          variant="secondary"
          loading={previews.isPending(OWNER)}
          loadingLabel={COPY.listening}
          onClick={() => void previews.play(OWNER, { voiceId: sourceId, text: phrase.trim() || undefined, ...adjustments })}
        >
          {COPY.listen}
        </Button>
        <Button variant="ghost" onClick={() => setAdjustments(NEUTRAL_ADJUSTMENTS)}>
          {COPY.reset}
        </Button>
      </div>
      {audioUrl && <audio className={styles.player} src={audioUrl} controls autoPlay data-testid="voice-preview" />}
      {previewError && <p role="alert" className={styles.error}>{previewError}</p>}
      <div className={styles.row}>
        <Input
          label={COPY.name}
          value={name}
          maxLength={80}
          placeholder={COPY.namePlaceholder}
          error={nameError ?? undefined}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />
      </div>
      <div className={styles.row}>
        {profile ? (
          <>
            <Button loading={actions.update.isPending} onClick={saveChanges}>
              {COPY.saveChanges}
            </Button>
            <Button variant="secondary" loading={actions.create.isPending} onClick={saveNew}>
              {COPY.saveCopy}
            </Button>
          </>
        ) : (
          <Button loading={actions.create.isPending} onClick={saveNew}>
            {COPY.save}
          </Button>
        )}
      </div>
      {saveError && <p role="alert" className={styles.error}>{saveError.message}</p>}
    </section>
  );
}
