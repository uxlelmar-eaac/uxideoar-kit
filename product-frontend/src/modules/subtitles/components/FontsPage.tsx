'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Banner, Button, Checkbox, Skeleton } from '@/common/ui';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import {
  isMigrationPending,
  MIGRATION_PENDING,
  useSubtitleActions,
  useSubtitleFonts,
} from '../hooks/useSubtitles';
import styles from '../styles/Subtitles.module.css';

const MAX_BYTES = 5 * 1024 * 1024;

const COPY = {
  title: 'Fuentes de subtítulos',
  back: '← Estilos',
  catalog: 'Catálogo',
  catalogHint:
    'Fuentes libres (OFL o Apache) que van con la app; sirven en la vista previa y en el render.',
  own: 'Tus fuentes',
  ownHint: 'Sube un .ttf o .otf de hasta 5 MB. Debe tener acentos y la ñ.',
  rights: 'Tengo derecho a usar esta fuente en mis videos.',
  upload: 'Subir fuente',
  file: 'Archivo de fuente (.ttf u .otf)',
  uploading: 'Subiendo…',
  uploaded: (family: string) => `Fuente «${family}» lista para tus estilos.`,
  tooBig: 'La fuente pasa de 5 MB.',
  remove: 'Borrar',
  removed: 'Fuente borrada. Los estilos que la usaban se dibujan con DejaVu Sans.',
  none: 'Aún no subiste fuentes.',
  faces: (n: number) => (n === 1 ? '1 variante' : `${n} variantes`),
  italic: 'cursiva',
};

/** `/app/subtitulos/fuentes`: catalog fonts and the user's own, with upload and delete. */
export default function FontsPage() {
  const fonts = useSubtitleFonts();
  const actions = useSubtitleActions();
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fail = (error: Error) => setMessage(error.message);
  const upload = () => {
    if (!file) return;
    if (file.size > MAX_BYTES) return setMessage(COPY.tooBig);
    actions.uploadFont.mutate(
      { file, rightsAck: rights },
      {
        onError: fail,
        onSuccess: font => {
          setMessage(COPY.uploaded(font.family));
          setFile(null);
          setRights(false);
        },
      },
    );
  };
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={fonts.isFetching} />
      <Link href="/app/subtitulos">{COPY.back}</Link>
      {isMigrationPending(fonts.error) && <Banner tone="warning">{MIGRATION_PENDING}</Banner>}
      {message && (
        <p className={styles.hint} role="status">
          {message}
        </p>
      )}
      <section className={styles.panel} aria-labelledby="fonts-own">
        <h2 id="fonts-own" className={styles.title}>
          {COPY.own}
        </h2>
        <p className={styles.hint}>{COPY.ownHint}</p>
        <div className={styles.row}>
          <input
            type="file"
            accept=".ttf,.otf,font/ttf,font/otf"
            aria-label={COPY.file}
            onChange={event => setFile(event.target.files?.[0] ?? null)}
          />
          <Checkbox
            label={COPY.rights}
            checked={rights}
            onChange={event => setRights(event.target.checked)}
          />
          <Button
            size="sm"
            disabled={!file || !rights || actions.uploadFont.isPending}
            onClick={upload}
          >
            {actions.uploadFont.isPending ? COPY.uploading : COPY.upload}
          </Button>
        </div>
        {fonts.isSuccess && fonts.data.user.length === 0 && (
          <p className={styles.hint}>{COPY.none}</p>
        )}
        <ul className={styles.list}>
          {(fonts.data?.user ?? []).map(font => (
            <li key={font.id} className={styles.listRow}>
              <span>
                <strong>{font.family}</strong> · {font.weight}
                {font.italic ? ` ${COPY.italic}` : ''} · {Math.round(font.sizeBytes / 1024)} KB
              </span>
              <Button
                size="sm"
                variant="danger"
                disabled={actions.deleteFont.isPending}
                onClick={() =>
                  actions.deleteFont.mutate(font.id, {
                    onError: fail,
                    onSuccess: () => setMessage(COPY.removed),
                  })
                }
              >
                {COPY.remove}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.panel} aria-labelledby="fonts-catalog">
        <h2 id="fonts-catalog" className={styles.title}>
          {COPY.catalog}
        </h2>
        <p className={styles.hint}>{COPY.catalogHint}</p>
        {fonts.isLoading && <Skeleton variant="block" height="8rem" />}
        <ul className={styles.list}>
          {(fonts.data?.catalog ?? []).map(font => (
            <li key={font.id} className={styles.listRow}>
              <strong>{font.label}</strong>
              <span className={styles.hint}>
                {COPY.faces(font.faces.length)} · {font.license}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
