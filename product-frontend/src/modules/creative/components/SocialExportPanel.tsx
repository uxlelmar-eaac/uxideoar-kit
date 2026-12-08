'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Checkbox } from '@/common/ui';
import type { PublishPlatform } from '@/modules/video/api/videos.api';
import { PLATFORM_LABEL, PUBLISH_PLATFORMS } from '@/modules/video/lib/videoLabels';
import { exportForSocial, type SocialAspect, type SocialExportResult } from '../api/creative.api';
import styles from '../styles/Creative.module.css';

const ASPECTS: Array<{ id: SocialAspect; label: string }> = [
  { id: '9:16', label: '9:16 vertical (TikTok, Reels, Shorts)' },
  { id: '1:1', label: '1:1 cuadrado (feed)' },
  { id: '16:9', label: '16:9 horizontal (YouTube, LinkedIn)' },
];

const COPY = {
  title: 'Exportar para redes',
  hint: 'Un render por formato, con tu kit de marca por defecto, y título, descripción y hashtags por plataforma.',
  formats: 'Formatos',
  platforms: 'Textos para',
  burn: 'Subtítulos quemados con estilo',
  export: 'Exportar',
  exporting: 'Encolando renders y escribiendo textos…',
  queued: (count: number) => `${count} render(s) en cola.`,
  open: 'Abrir en Videos',
  copyFailed: (platform: string, reason: string) => `${platform}: no se escribieron los textos (${reason}).`,
};

const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...new Set([...list, item])] : list.filter((x) => x !== item));

/** Video stage: the project out to 9:16, 1:1 and 16:9 with copy per network. */
export default function SocialExportPanel({ projectId }: { projectId: string | null }) {
  const [aspects, setAspects] = useState<SocialAspect[]>(['9:16', '1:1', '16:9']);
  const [platforms, setPlatforms] = useState<PublishPlatform[]>([...PUBLISH_PLATFORMS]);
  const [burn, setBurn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SocialExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await exportForSocial(projectId, { aspects, burnSubtitles: burn, platforms }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="social-export">
      <h3 id="social-export" className={styles.title}>
        {COPY.title}
      </h3>
      <p className={styles.muted}>{COPY.hint}</p>
      <fieldset className={styles.fields}>
        <legend className={styles.templateName}>{COPY.formats}</legend>
        {ASPECTS.map((aspect) => (
          <Checkbox
            key={aspect.id}
            label={aspect.label}
            checked={aspects.includes(aspect.id)}
            onChange={(event) => setAspects((list) => toggle(list, aspect.id, event.target.checked))}
          />
        ))}
      </fieldset>
      <fieldset className={styles.fields}>
        <legend className={styles.templateName}>{COPY.platforms}</legend>
        {PUBLISH_PLATFORMS.map((platform) => (
          <Checkbox
            key={platform}
            label={PLATFORM_LABEL[platform]}
            checked={platforms.includes(platform)}
            onChange={(event) => setPlatforms((list) => toggle(list, platform, event.target.checked))}
          />
        ))}
      </fieldset>
      <Checkbox label={COPY.burn} checked={burn} onChange={(event) => setBurn(event.target.checked)} />
      <div className={styles.row}>
        <Button
          variant="primary"
          size="sm"
          disabled={!projectId || aspects.length === 0 || busy}
          loading={busy}
          loadingLabel={COPY.exporting}
          onClick={() => void run()}
        >
          {COPY.export}
        </Button>
        {result && (
          <>
            <span className={styles.muted} role="status">
              {COPY.queued(result.jobs.length)}
            </span>
            <Link href={`/app/studio/videos/${result.videoId}`}>{COPY.open}</Link>
          </>
        )}
      </div>
      {error && (
        <p className={styles.muted} role="alert">
          {error}
        </p>
      )}
      {result &&
        (Object.entries(result.publishErrors) as Array<[PublishPlatform, string]>).map(([platform, reason]) => (
          <p key={platform} className={styles.muted}>
            {COPY.copyFailed(PLATFORM_LABEL[platform], reason)}
          </p>
        ))}
    </section>
  );
}
