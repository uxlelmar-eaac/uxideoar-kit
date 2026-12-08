'use client';

import { useState } from 'react';
import { Button, Checkbox, Input, Textarea } from '@/common/ui';
import { CLONE_MAX_SAMPLES, VOICE_DESCRIPTION_MIN_CHARS } from '../../api/audio.api';
import { VoiceRecorder } from '@/modules/voices/components/VoiceRecorder';
import { useCreateVoice } from '../../hooks/useAudioGeneration';
import styles from '../../styles/StudioAudio.module.css';

type Mode = 'design' | 'clone';

const COPY = {
  design: 'Generar con una descripción',
  clone: 'Clonar desde mis audios',
  upload: 'Sube a tu biblioteca uno o más audios con tu voz para clonarla, o grábala aquí.',
  record: 'Grabar una muestra',
  created: 'Voz creada y elegida para narrar.',
  consent:
    'Confirmo que la voz es mía o que la persona que habla en estos audios me dio permiso para clonarla, y que no la usaré para suplantar a nadie.',
};

/** Creates a new voice: designed from a description or cloned from library audio. */
export default function VoiceCreator({
  audioOptions,
  onCreated,
}: {
  audioOptions: ReadonlyArray<{ id: number; name: string }>;
  onCreated: (voiceId: string) => void;
}) {
  const create = useCreateVoice();
  const [mode, setMode] = useState<Mode>('design');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [samples, setSamples] = useState<number[]>([]);
  const [isConsentConfirmed, setConsentConfirmed] = useState(false);
  const [isRecording, setRecording] = useState(false);

  const toggle = (id: number) =>
    setSamples(current =>
      current.includes(id)
        ? current.filter(value => value !== id)
        : current.length < CLONE_MAX_SAMPLES
          ? [...current, id]
          : current,
    );

  const ready =
    name.trim().length >= 2 &&
    (mode === 'design'
      ? description.trim().length >= VOICE_DESCRIPTION_MIN_CHARS
      : samples.length > 0 && isConsentConfirmed);

  const submit = () => {
    const input =
      mode === 'design'
        ? { kind: 'design' as const, name: name.trim(), description: description.trim() }
        : {
            kind: 'clone' as const,
            name: name.trim(),
            assetIds: samples,
            consentConfirmed: true as const,
          };
    create.mutate(input, { onSuccess: result => onCreated(result.voiceId) });
  };

  return (
    <details className={styles.creator}>
      <summary>Crear una voz nueva</summary>
      <div className={styles.row} role="radiogroup" aria-label="Cómo crear la voz">
        <Button
          aria-checked={mode === 'design'}
          onClick={() => setMode('design')}
          role="radio"
          size="sm"
          type="button"
          variant={mode === 'design' ? 'primary' : 'secondary'}
        >
          {COPY.design}
        </Button>
        <Button
          aria-checked={mode === 'clone'}
          onClick={() => setMode('clone')}
          role="radio"
          size="sm"
          type="button"
          variant={mode === 'clone' ? 'primary' : 'secondary'}
        >
          {COPY.clone}
        </Button>
      </div>
      <Input
        label="Nombre de la voz"
        maxLength={60}
        onChange={event => setName(event.target.value)}
        value={name}
      />
      {mode === 'design' ? (
        <Textarea
          hint={`Mínimo ${VOICE_DESCRIPTION_MIN_CHARS} caracteres: edad, acento, tono y ritmo.`}
          label="Descripción de la voz"
          maxLength={1000}
          onChange={event => setDescription(event.target.value)}
          rows={3}
          value={description}
        />
      ) : isRecording ? (
        <VoiceRecorder
          onCancel={() => setRecording(false)}
          onRecorded={asset => {
            setRecording(false);
            toggle(asset.id);
          }}
        />
      ) : audioOptions.length === 0 ? (
        <div className={styles.row}>
          <p className={styles.hint}>{COPY.upload}</p>
          <Button onClick={() => setRecording(true)} size="sm" type="button" variant="secondary">
            {COPY.record}
          </Button>
        </div>
      ) : (
        <fieldset className={styles.samples}>
          <legend className={styles.hint}>Audios de muestra (hasta {CLONE_MAX_SAMPLES})</legend>
          {audioOptions.map(asset => (
            <Checkbox
              checked={samples.includes(asset.id)}
              className={styles.sample}
              key={asset.id}
              label={asset.name}
              onChange={() => toggle(asset.id)}
            />
          ))}
          <Button onClick={() => setRecording(true)} size="sm" type="button" variant="secondary">
            {COPY.record}
          </Button>
          <Checkbox
            checked={isConsentConfirmed}
            label={COPY.consent}
            onChange={event => setConsentConfirmed(event.target.checked)}
          />
        </fieldset>
      )}
      <div className={styles.row}>
        <Button disabled={!ready || create.isPending} onClick={submit} type="button">
          {create.isPending ? 'Creando…' : mode === 'design' ? 'Generar voz' : 'Clonar voz'}
        </Button>
      </div>
      {create.isSuccess && (
        <p className={styles.status} role="status">
          {COPY.created}
        </p>
      )}
      {create.error && (
        <p className={styles.status} role="alert">
          {create.error.message}
        </p>
      )}
    </details>
  );
}
