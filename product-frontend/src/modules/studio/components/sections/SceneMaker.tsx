'use client';

import { useState } from 'react';
import { Button, Input, Select, Textarea } from '@/common/ui';
import { useUploadAssetMutation } from '@/modules/assets/hooks/useAssets';
import {
  SCENE_CARD_TEXT_MAX,
  sceneCardFile,
  type SceneCardSpec,
  type SceneFill,
} from '../../lib/sceneCards';
import styles from '../../styles/SceneMaker.module.css';

type MakerKind = 'text' | 'color' | 'clip';

const CLIP_ACCEPT = 'video/mp4,video/webm';

const COPY = {
  legend: 'Crear una escena',
  kinds: { text: 'Tarjeta de texto', color: 'Color o degradado', clip: 'Clip corto' },
  text: 'Texto o cita',
  author: 'Autor (opcional)',
  textColor: 'Color del texto',
  from: 'Color inicial',
  to: 'Color final',
  fill: 'Relleno',
  fills: { solid: 'Color sólido', vertical: 'Degradado vertical', diagonal: 'Degradado diagonal' },
  clip: 'Archivo de video (MP4 o WebM, hasta 40 MB)',
  clipHint: 'El clip se repite hasta cubrir la escena y su sonido no se usa.',
  create: 'Crear escena',
  creating: 'Creando…',
  done: 'Escena lista: quedó como fondo y en tu biblioteca.',
};

/** Escenas: makes a text card, a colour background or uploads a clip for the selected scene. */
export default function SceneMaker({
  width,
  height,
  disabled = false,
  initialText = '',
  onCreated,
}: {
  width: number;
  height: number;
  disabled?: boolean;
  /** Text card starts with the scene text. */
  initialText?: string;
  onCreated: (assetId: number) => void;
}) {
  const upload = useUploadAssetMutation();
  const [kind, setKind] = useState<MakerKind>('text');
  const [text, setText] = useState(initialText.slice(0, SCENE_CARD_TEXT_MAX));
  const [author, setAuthor] = useState('');
  const [textColor, setTextColor] = useState('#ffffff');
  const [from, setFrom] = useState('#1f2937');
  const [to, setTo] = useState('#7c3aed');
  const [fill, setFill] = useState<SceneFill>('diagonal');
  const [clip, setClip] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = kind === 'text' ? text.trim().length > 0 : kind === 'clip' ? clip !== null : true;

  const create = async () => {
    setError(null);
    setBusy(true);
    try {
      const background = { from, to, fill };
      const spec: SceneCardSpec =
        kind === 'text' ? { kind, text, author, textColor, background } : { kind: 'color', background };
      const file = kind === 'clip' && clip ? clip : await sceneCardFile(spec, width, height);
      const asset = await upload.mutateAsync(file);
      onCreated(asset.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <fieldset className={styles.panel} disabled={disabled}>
      <legend className={styles.legend}>{COPY.legend}</legend>
      <div className={styles.row} role="radiogroup" aria-label={COPY.legend}>
        {(Object.keys(COPY.kinds) as MakerKind[]).map(option => (
          <Button
            aria-checked={kind === option}
            key={option}
            onClick={() => setKind(option)}
            role="radio"
            size="sm"
            type="button"
            variant={kind === option ? 'primary' : 'secondary'}
          >
            {COPY.kinds[option]}
          </Button>
        ))}
      </div>
      {kind === 'text' && (
        <>
          <Textarea
            label={COPY.text}
            maxLength={SCENE_CARD_TEXT_MAX}
            onChange={event => setText(event.target.value)}
            rows={3}
            value={text}
          />
          <div className={styles.row}>
            <Input label={COPY.author} maxLength={60} onChange={event => setAuthor(event.target.value)} value={author} />
            <Input label={COPY.textColor} onChange={event => setTextColor(event.target.value)} type="color" value={textColor} />
          </div>
        </>
      )}
      {kind !== 'clip' ? (
        <div className={styles.row}>
          <Select
            label={COPY.fill}
            onChange={event => setFill(event.target.value as SceneFill)}
            options={(Object.keys(COPY.fills) as SceneFill[]).map(value => ({ value, label: COPY.fills[value] }))}
            value={fill}
          />
          <Input label={COPY.from} onChange={event => setFrom(event.target.value)} type="color" value={from} />
          {fill !== 'solid' && (
            <Input label={COPY.to} onChange={event => setTo(event.target.value)} type="color" value={to} />
          )}
        </div>
      ) : (
        <>
          <label className={styles.file}>
            {COPY.clip}
            <input accept={CLIP_ACCEPT} onChange={event => setClip(event.target.files?.[0] ?? null)} type="file" />
          </label>
          <p className={styles.hint}>{COPY.clipHint}</p>
        </>
      )}
      <div className={styles.row}>
        <Button disabled={!ready || busy} onClick={() => void create()} type="button">
          {busy ? COPY.creating : COPY.create}
        </Button>
      </div>
      {upload.isSuccess && !busy && !error && (
        <p className={styles.status} role="status">
          {COPY.done}
        </p>
      )}
      {error && (
        <p className={styles.status} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
