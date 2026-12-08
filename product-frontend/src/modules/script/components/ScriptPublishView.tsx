'use client';

import React, { useEffect, useState } from 'react';
import { HiOutlineClipboardDocument, HiOutlineSparkles } from 'react-icons/hi2';
import { Button, Input, Textarea } from '@/common/ui';
import type { ScriptDetail, ScriptPublish } from '../api/scripts.api';
import styles from '../styles/ScriptWorkspace.module.css';

const TITLE_SOFT_LIMIT = 70;

const COPY = {
  heading: 'Publicar',
  description: 'Título, descripción y hashtags para subir el video. Tu modelo los propone a partir del guion; edítalos a tu gusto.',
  write: 'Escribir con IA',
  rewrite: 'Proponer otros',
  writing: 'Escribiendo…',
  title: 'Título',
  titleHint: (length: number) => `${length} / ${TITLE_SOFT_LIMIT} caracteres recomendados`,
  description_: 'Descripción',
  hashtags: 'Hashtags',
  hashtagsHint: 'Separados por espacios.',
  save: 'Guardar',
  saved: 'Guardado',
  copy: 'Copiar todo',
  copied: 'Copiado',
  empty: 'Escribe el guion antes de preparar la publicación.',
};

const toTags = (value: string): string[] =>
  value
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`));

/** «Publicar»: the copy that goes with the video, written by the model and edited by hand. */
export function ScriptPublishView({
  script,
  onWrite,
  writing,
  error,
  onSave,
  saving,
}: {
  script: ScriptDetail;
  onWrite: () => void;
  writing: boolean;
  error: string | null;
  onSave: (publish: ScriptPublish) => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTitle(script.publish?.title ?? '');
    setDescription(script.publish?.description ?? '');
    setHashtags(script.publish?.hashtags.join(' ') ?? '');
  }, [script.publish]);

  const current: ScriptPublish = { title: title.trim(), description: description.trim(), hashtags: toTags(hashtags) };
  const dirty =
    current.title !== (script.publish?.title ?? '') ||
    current.description !== (script.publish?.description ?? '') ||
    current.hashtags.join(' ') !== (script.publish?.hashtags.join(' ') ?? '');
  const hasText = script.wordCount > 0;

  const copyAll = async () => {
    const text = [current.title, current.description, current.hashtags.join(' ')].filter(Boolean).join('\n\n');
    await navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={styles.stack}>
      <header className={styles.row}>
        <div className={styles.spacer}>
          <h2 className={styles.sectionTitle}>{COPY.heading}</h2>
          <p className={styles.hint}>{COPY.description}</p>
        </div>
        <Button
          variant="secondary"
          iconStart={<HiOutlineSparkles />}
          loading={writing}
          loadingLabel={COPY.writing}
          disabled={!hasText}
          onClick={onWrite}
        >
          {script.publish ? COPY.rewrite : COPY.write}
        </Button>
      </header>
      {!hasText && <p className={styles.hint}>{COPY.empty}</p>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.copyBox}>
        <Input
          label={COPY.title}
          hint={COPY.titleHint(title.trim().length)}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Textarea
          label={COPY.description_}
          autoGrow
          rows={4}
          value={description}
          maxLength={5000}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Input
          label={COPY.hashtags}
          hint={COPY.hashtagsHint}
          value={hashtags}
          maxLength={1000}
          onChange={(event) => setHashtags(event.target.value)}
        />
        <div className={styles.row}>
          <span className={styles.spacer} />
          <Button
            variant="ghost"
            iconStart={<HiOutlineClipboardDocument />}
            disabled={!current.title && !current.description}
            onClick={() => void copyAll()}
          >
            {copied ? COPY.copied : COPY.copy}
          </Button>
          <Button loading={saving} disabled={!dirty} onClick={() => onSave(current)}>
            {dirty ? COPY.save : COPY.saved}
          </Button>
        </div>
      </div>
    </div>
  );
}
