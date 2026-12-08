'use client';

import { useRef, useState } from 'react';
import { Button, Checkbox, Input, Select } from '@/common/ui';
import { useUploadAssetMutation } from '@/modules/assets/hooks/useAssets';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import { voiceErrorMessage, type VoiceProfile } from '../api/voice-library.api';
import { useVoiceLibraryActions } from '../hooks/useVoiceLibrary';
import { VoiceRecorder } from './VoiceRecorder';
import styles from '../styles/VoiceLibrary.module.css';

const COPY = {
  title: 'Clonar una voz en local',
  intro:
    'Graba, sube o elige de 5 a 20 segundos de una sola persona hablando, sin música ni ruido. La voz se genera en tu propio equipo, sin enviar el audio a ningún servicio de pago.',
  sample: 'Muestra de voz',
  pickSample: 'Elige un audio de tu biblioteca',
  upload: 'Subir audio',
  record: 'Grabar',
  recorded: 'Grabación guardada en tu biblioteca y elegida como muestra.',
  uploading: 'Subiendo…',
  name: 'Nombre de la voz',
  namePlaceholder: 'Ej. Mi voz',
  consent:
    'Tengo permiso expreso de la persona que habla en la muestra para clonar su voz y usarla en mis videos.',
  consentHint: 'Guardamos quién lo confirmó y cuándo.',
  submit: 'Clonar voz',
  submitting: 'Guardando la muestra…',
  needSample: 'Elige o sube una muestra de voz.',
  needName: 'Ponle un nombre de al menos 2 letras.',
  needConsent: 'Confirma que tienes permiso de la persona cuya voz vas a clonar.',
  off: 'El motor de clonado no está disponible ahora; puedes seguir ajustando voces del catálogo.',
};

export interface VoiceCloneFormProps {
  /** The engine answers; without it the form stays visible but disabled. */
  engineReady: boolean;
  onCloned: (profile: VoiceProfile) => void;
}

/** Sample, name and the speaker's consent; the clone lands in the library ready to adjust. */
export function VoiceCloneForm({ engineReady, onCloned }: VoiceCloneFormProps) {
  const assets = useStudioAssets(true);
  const upload = useUploadAssetMutation();
  const { clone } = useVoiceLibraryActions();
  const fileRef = useRef<HTMLInputElement>(null);
  const [assetId, setAssetId] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isRecording, setRecording] = useState(false);
  const [recordedName, setRecordedName] = useState<string | null>(null);

  const audios = (assets.data ?? []).filter(asset => asset.kind === 'AUDIO');

  const onFile = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: asset => {
        setAssetId(String(asset.id));
        setRecordedName(null);
        void assets.refetch();
      },
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = !assetId
      ? COPY.needSample
      : name.trim().length < 2
        ? COPY.needName
        : !consent
          ? COPY.needConsent
          : null;
    setFormError(problem);
    if (problem) return;
    clone.mutate(
      { name: name.trim(), assetId: Number(assetId), consentConfirmed: true },
      {
        onSuccess: profile => {
          setName('');
          setConsent(false);
          onCloned(profile);
        },
      },
    );
  };

  const error =
    formError ??
    upload.error?.message ??
    (clone.error ? voiceErrorMessage(clone.error.message) : null);
  return (
    <form className={styles.card} onSubmit={submit} aria-labelledby="voice-clone">
      <h2 id="voice-clone" className={styles.cardTitle}>
        {COPY.title}
      </h2>
      <p className={styles.hint}>{COPY.intro}</p>
      {!engineReady && <p className={styles.hint}>{COPY.off}</p>}
      <div className={styles.row}>
        <Select
          label={COPY.sample}
          value={assetId}
          disabled={!engineReady}
          placeholder={COPY.pickSample}
          onChange={event => {
            setAssetId(event.target.value);
            setRecordedName(null);
          }}
          options={audios.map(asset => ({ value: String(asset.id), label: asset.name }))}
        />
        <Button
          variant="secondary"
          disabled={!engineReady}
          loading={upload.isPending}
          loadingLabel={COPY.uploading}
          onClick={() => fileRef.current?.click()}
        >
          {COPY.upload}
        </Button>
        <Button
          variant="secondary"
          disabled={!engineReady || isRecording}
          aria-expanded={isRecording}
          data-testid="voice-sample-record"
          onClick={() => setRecording(true)}
        >
          {COPY.record}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          data-testid="voice-sample-file"
          onChange={event => onFile(event.target.files?.[0])}
        />
      </div>
      {isRecording && (
        <VoiceRecorder
          onCancel={() => setRecording(false)}
          onRecorded={asset => {
            setAssetId(String(asset.id));
            setRecordedName(asset.name);
            setRecording(false);
            void assets.refetch();
          }}
        />
      )}
      {recordedName && (
        <p role="status" className={styles.hint}>
          {COPY.recorded}
        </p>
      )}
      <Input
        label={COPY.name}
        value={name}
        maxLength={80}
        disabled={!engineReady}
        placeholder={COPY.namePlaceholder}
        onChange={event => setName(event.target.value)}
      />
      <Checkbox
        id="voice-clone-consent"
        checked={consent}
        disabled={!engineReady}
        label={COPY.consent}
        description={COPY.consentHint}
        onChange={event => setConsent(event.target.checked)}
      />
      <div className={styles.row}>
        <Button
          type="submit"
          disabled={!engineReady}
          loading={clone.isPending}
          loadingLabel={COPY.submitting}
        >
          {COPY.submit}
        </Button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
