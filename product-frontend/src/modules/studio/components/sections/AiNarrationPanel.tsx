'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, Select } from '@/common/ui';
import { isAudioNotConnected, useNarrateText, useProviderVoices } from '../../hooks/useAudioGeneration';
import styles from '../../styles/StudioAudio.module.css';
import VoiceCreator from './VoiceCreator';

const CATEGORY_LABELS: Record<string, string> = {
  premade: 'Sistema',
  cloned: 'Clonada',
  generated: 'Diseñada',
  professional: 'Profesional',
};

const COPY = {
  connectHint: 'Conecta tu clave de ElevenLabs para narrar con voces del sistema, clonar tu voz o generar música.',
  ready: 'Narración lista: se usará en el video y quedó en tu biblioteca.',
};

interface AiNarrationPanelProps {
  scriptText: string;
  audioOptions: ReadonlyArray<{ id: number; name: string }>;
  onNarrationReady: (assetId: number) => void;
}

/** ElevenLabs: narrate the script with a system, cloned or designed voice. */
export default function AiNarrationPanel({ scriptText, audioOptions, onNarrationReady }: AiNarrationPanelProps) {
  const voices = useProviderVoices();
  const narrate = useNarrateText();
  const [picked, setPicked] = useState('');
  const list = Array.isArray(voices.data) ? voices.data : [];
  const voiceId = picked || list[0]?.id || '';
  const text = scriptText.trim();

  if (isAudioNotConnected(voices.error)) {
    return (
      <fieldset className={styles.panel}>
        <legend className={styles.legend}>Voz con IA</legend>
        <p className={styles.hint}>
          {COPY.connectHint}
        </p>
        <Link href="/app/ai">Conectar ElevenLabs</Link>
      </fieldset>
    );
  }

  const run = () =>
    narrate.mutate({ voiceId, text }, { onSuccess: asset => onNarrationReady(asset.id) });

  return (
    <fieldset className={styles.panel}>
      <legend className={styles.legend}>Voz con IA</legend>
      <div className={styles.row}>
        <Select
          className={styles.grow}
          disabled={voices.isLoading || list.length === 0}
          label="Voz de ElevenLabs"
          onChange={event => setPicked(event.target.value)}
          options={list.map(voice => ({
            value: voice.id,
            label: `${voice.name} · ${CATEGORY_LABELS[voice.category] ?? voice.category}`,
          }))}
          value={voiceId}
        />
        <Button disabled={!voiceId || !text || narrate.isPending} onClick={run} type="button">
          {narrate.isPending ? 'Narrando…' : 'Narrar el guion'}
        </Button>
      </div>
      {!text && <p className={styles.hint}>Escribe o genera el guion para poder narrarlo.</p>}
      {narrate.isSuccess && (
        <p className={styles.status} role="status">
          {COPY.ready}
        </p>
      )}
      {(narrate.error || (voices.error && !isAudioNotConnected(voices.error))) && (
        <p className={styles.status} role="alert">
          {(narrate.error ?? voices.error)?.message}
        </p>
      )}
      <VoiceCreator audioOptions={audioOptions} onCreated={setPicked} />
    </fieldset>
  );
}
