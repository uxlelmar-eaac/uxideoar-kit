'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Banner, Button, Skeleton } from '@/common/ui';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import listStyles from '@/modules/audio/styles/AudioList.module.css';
import type { VoiceEngineStatus, VoiceProfile } from '../api/voice-library.api';
import { usePreviewAudio } from '../hooks/usePreviewAudio';
import { useVoiceEngine, useVoiceLibrary } from '../hooks/useVoiceLibrary';
import styles from '../styles/VoiceLibrary.module.css';
import { VoiceAdjuster } from './VoiceAdjuster';
import { VoiceCloneForm } from './VoiceCloneForm';
import { VoiceLibraryList } from './VoiceLibraryList';

const COPY = {
  title: 'Biblioteca de voces',
  back: '← Voz y música',
  startNew: 'Empezar una voz nueva',
  loadError: 'No se pudo cargar tu biblioteca de voces.',
  off: 'El clonado local no está instalado. Quien administra la plataforma puede activarlo en Raíz → Preparación → «Motor de clonado de voz». Mientras tanto puedes ajustar y guardar voces del catálogo.',
  down: 'El motor de clonado está configurado pero no responde. Revisa que esté encendido (Raíz → Preparación). Las voces del catálogo siguen disponibles.',
  up: (engine: VoiceEngineStatus['clone']) =>
    `Motor de clonado local listo${engine.device ? ` (${engine.device === 'cpu' ? 'CPU' : engine.device.toUpperCase()})` : ''}${engine.model ? ` · ${engine.model}` : ''}${engine.license ? `, licencia ${engine.license}` : ''}.`,
  saved: (name: string) => `«${name}» quedó guardada. Ya puedes elegirla en el estudio, en presentadores, en tus pistas y en tu kit de marca.`,
  noRubberband: 'Este FFmpeg no trae Rubber Band: el timbre se moverá junto con el tono.',
};

function EngineBanner({ engine }: { engine?: VoiceEngineStatus }) {
  if (!engine) return null;
  const { clone } = engine;
  return (
    <>
      {clone.state === 'up' ? (
        <p className={styles.hint} data-testid="voice-engine-up">{COPY.up(clone)}</p>
      ) : (
        <Banner tone="warning">
          <span data-testid="voice-engine-off">{clone.state === 'off' ? COPY.off : COPY.down}</span>
        </Banner>
      )}
      {!engine.rubberband && <p className={styles.hint}>{COPY.noRubberband}</p>}
    </>
  );
}

/** `/app/studio/voz-y-musica/voces`: local cloning, adjustments with a live test and the saved voices. */
export function VoiceLibraryPage() {
  const library = useVoiceLibrary();
  const engine = useVoiceEngine();
  const previews = usePreviewAudio();
  const [editing, setEditing] = useState<VoiceProfile | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const profiles = Array.isArray(library.data) ? library.data : [];

  const adjust = (profile: VoiceProfile) => {
    setEditing(profile);
    setSaved(null);
    document.getElementById('voice-adjuster')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={listStyles.page}>
      <StudioPageTitle title={COPY.title} />
      <div className={listStyles.clamp}>
        <Link href="/app/studio/voz-y-musica" className={styles.back}>
          {COPY.back}
        </Link>
        <EngineBanner engine={engine.data} />
        <VoiceCloneForm engineReady={engine.data?.clone.state === 'up'} onCloned={adjust} />
        {editing && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
              {COPY.startNew}
            </Button>
          </div>
        )}
        <VoiceAdjuster
          key={editing?.id ?? 'new'}
          profile={editing ?? undefined}
          library={profiles}
          previews={previews}
          onSaved={(profile) => {
            setEditing(profile);
            setSaved(profile.name);
          }}
        />
        {saved && (
          <p role="status" className={styles.hint}>
            {COPY.saved(saved)}
          </p>
        )}
        {library.isLoading && <Skeleton variant="block" height="8rem" />}
        {library.isError && (
          <p role="alert" className={styles.error}>
            {COPY.loadError}
          </p>
        )}
        {library.isSuccess && (
          <VoiceLibraryList
            profiles={profiles}
            previews={previews}
            onAdjust={adjust}
            onRemoved={(id) => editing?.id === id && setEditing(null)}
          />
        )}
      </div>
    </div>
  );
}
