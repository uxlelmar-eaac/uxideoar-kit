'use client';

import { useState } from 'react';
import { Button, Checkbox, Input } from '@/common/ui';
import { MUSIC_MAX_SECONDS, MUSIC_MIN_SECONDS } from '../../api/audio.api';
import { isAudioNotConnected, useComposeMusic } from '../../hooks/useAudioGeneration';
import styles from '../../styles/StudioAudio.module.css';

const DEFAULT_SECONDS = 60;

const COPY = {
  legend: 'Generar música',
  ready: 'Música lista: se usará de fondo y quedó en tu biblioteca.',
};

/** ElevenLabs music: describe a track, generate it and use it as background. */
export default function AiMusicPanel({ onMusicReady }: { onMusicReady: (assetId: number) => void }) {
  const compose = useComposeMusic();
  const [prompt, setPrompt] = useState('');
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS);
  const [instrumental, setInstrumental] = useState(true);
  const validLength = seconds >= MUSIC_MIN_SECONDS && seconds <= MUSIC_MAX_SECONDS;

  const run = () =>
    compose.mutate(
      { prompt: prompt.trim(), seconds, instrumental },
      { onSuccess: asset => onMusicReady(asset.id) },
    );

  return (
    <fieldset className={styles.panel}>
      <legend className={styles.legend}>{COPY.legend}</legend>
      <Input
        label="Describe la música"
        maxLength={500}
        onChange={event => setPrompt(event.target.value)}
        placeholder="Piano suave y cuerdas, tono inspirador, sin batería"
        value={prompt}
      />
      <div className={styles.row}>
        <Input
          label="Duración (segundos)"
          max={MUSIC_MAX_SECONDS}
          min={MUSIC_MIN_SECONDS}
          onChange={event => setSeconds(Number(event.target.value))}
          type="number"
          value={seconds}
        />
        <Checkbox
          checked={instrumental}
          id="music-instrumental"
          label="Solo instrumental"
          onChange={event => setInstrumental(event.target.checked)}
        />
        <Button
          disabled={prompt.trim().length < 3 || !validLength || compose.isPending}
          onClick={run}
          type="button"
        >
          {compose.isPending ? 'Componiendo…' : 'Generar música'}
        </Button>
      </div>
      {compose.isSuccess && (
        <p className={styles.status} role="status">
          {COPY.ready}
        </p>
      )}
      {compose.error && (
        <p className={styles.status} role="alert">
          {isAudioNotConnected(compose.error)
            ? 'Conecta tu clave de ElevenLabs en Conexiones de IA para generar música.'
            : compose.error.message}
        </p>
      )}
    </fieldset>
  );
}
