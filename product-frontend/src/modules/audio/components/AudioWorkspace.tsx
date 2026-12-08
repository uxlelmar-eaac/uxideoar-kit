'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { HiArrowLeft, HiEllipsisVertical, HiOutlineMicrophone, HiOutlineSparkles } from 'react-icons/hi2';
import {
  Banner,
  Button,
  HeaderBar,
  IconButton,
  MenuButton,
  Skeleton,
  SplitView,
  StatusPage,
  ToastProvider,
  useToast,
  type SplitViewPane,
} from '@/common/ui';
import type { AudioTrackDetail, AudioTrackPatch } from '../api/audio-tracks.api';
import { useAudioTrackActions, useAudioTrackDetail } from '../hooks/useAudioTrack';
import { useAutosavedTrackBlocks } from '../hooks/useAutosavedTrackBlocks';
import { AUDIO_LIST_HREF, AUDIO_STATUS_LABEL } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';
import { AudioBasePanel } from './AudioBasePanel';
import { AudioCaptionsView } from './AudioCaptionsView';
import { AudioEffectsView } from './AudioEffectsView';
import { AudioMixView } from './AudioMixView';
import { AudioMusicView } from './AudioMusicView';
import { DeleteAudioTrackDialog, UseAudioInVideoDialog } from './AudioTrackDialogs';
import { AudioVersionsView } from './AudioVersionsView';
import { AudioVoiceView } from './AudioVoiceView';
import { AudioPaneTabs, AudioViewSwitcher, type AudioView } from './AudioWorkspaceNav';

const COPY = {
  back: 'Volver a Voz y música',
  generateAll: 'Generar todo',
  generating: 'Generando…',
  menu: 'Más acciones',
  useInVideo: 'Usar en un video',
  mix: 'Mezclar ahora',
  saveVersion: 'Guardar versión',
  remove: 'Borrar pista',
  sidebar: 'Base de la pista',
  saving: 'Guardando…',
  unsaved: 'Cambios sin guardar',
  fromScript: (title: string) => `De «${title}»`,
  notFound: 'No encontramos esta pista',
  notFoundDescription: 'Puede que la hayas borrado o que pertenezca a otra cuenta.',
  backToList: 'Ver mis pistas',
  versionSaved: 'Versión guardada',
  mixed: 'Mezcla lista: la pista ya puede usarse en un video.',
  generated: 'Pista generada y mezclada. La versión anterior quedó en Versiones.',
  linked: (title: string) => `«${title}» ahora usa esta pista`,
  synced: 'Bloques actualizados con el guion. Las tomas viejas quedaron marcadas como desactualizadas.',
  shortcuts: 'Ctrl+Enter genera todo · Ctrl+S guarda una versión',
};

function Workshop({ track }: { track: AudioTrackDetail }) {
  const router = useRouter();
  const toast = useToast();
  const actions = useAudioTrackActions(track.id);
  const [view, setView] = useState<AudioView>('voice');
  const [narrowPane, setNarrowPane] = useState<SplitViewPane>('content');
  const [linkOpen, setLinkOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const fail = useCallback((error: Error) => toast.show({ message: error.message }), [toast]);
  const { blocks, editText, flush, saveState } = useAutosavedTrackBlocks(track, fail);
  const generating = actions.generateAll.isPending || track.status === 'GENERATING';

  const patch = (input: AudioTrackPatch) => actions.update.mutate(input, { onError: fail });

  const generateAll = async () => {
    if (generating) return;
    await flush();
    actions.generateAll.mutate(undefined, {
      onSuccess: () => toast.show({ message: COPY.generated }),
      onError: fail,
    });
  };

  const saveVersion = async () => {
    await flush();
    actions.saveVersion.mutate(undefined, { onSuccess: () => toast.show({ message: COPY.versionSaved }), onError: fail });
  };

  const mix = async () => {
    await flush();
    actions.mix.mutate(undefined, { onSuccess: () => toast.show({ message: COPY.mixed }), onError: fail });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void generateAll();
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveVersion();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const saveLabel = saveState === 'saving' ? COPY.saving : saveState === 'unsaved' ? COPY.unsaved : null;
  const subtitle = [
    generating ? AUDIO_STATUS_LABEL.GENERATING : (saveLabel ?? AUDIO_STATUS_LABEL[track.status]),
    track.script ? COPY.fromScript(track.script.title) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const allChosen = track.blocks.length > 0 && track.timeline.every((entry) => entry.takeId);

  const content = (
    <div className={styles.contentPane}>
      <AudioViewSwitcher view={view} onChange={setView} />
      <div className={styles.view}>
        <div className={styles.stack}>
          {track.lastError && !generating && <Banner tone="error">{track.lastError}</Banner>}
          {view === 'voice' && (
            <AudioVoiceView
              track={track}
              blocks={blocks}
              onText={editText}
              flush={flush}
              actions={actions}
              onError={fail}
              generating={generating}
            />
          )}
          {view === 'music' && <AudioMusicView track={track} actions={actions} onError={fail} disabled={generating} />}
          {view === 'effects' && <AudioEffectsView track={track} actions={actions} onError={fail} disabled={generating} />}
          {view === 'mix' && <AudioMixView track={track} actions={actions} onError={fail} disabled={generating} />}
          {view === 'captions' && <AudioCaptionsView track={track} onError={fail} />}
          {view === 'versions' && <AudioVersionsView trackId={track.id} onError={fail} disabled={generating} />}
        </div>
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <HeaderBar
        title={track.title}
        subtitle={subtitle}
        busy={generating || saveState === 'saving'}
        titleAlign="start"
        start={<IconButton aria-label={COPY.back} icon={<HiArrowLeft />} onClick={() => router.push(AUDIO_LIST_HREF)} />}
        end={
          <>
            <Button
              onClick={() => void generateAll()}
              loading={generating}
              loadingLabel={COPY.generating}
              iconStart={<HiOutlineSparkles />}
              disabled={track.blocks.length === 0}
              title={COPY.shortcuts}
            >
              {COPY.generateAll}
            </Button>
            <MenuButton
              label={COPY.menu}
              icon={<HiEllipsisVertical size={20} />}
              items={[
                { label: COPY.useInVideo, onSelect: () => setLinkOpen(true) },
                { label: COPY.mix, disabled: generating || !allChosen, onSelect: () => void mix() },
                { label: COPY.saveVersion, disabled: generating, onSelect: () => void saveVersion() },
                { label: COPY.remove, danger: true, onSelect: () => setConfirmOpen(true) },
              ]}
            />
          </>
        }
      />
      <SplitView
        sidebarLabel={COPY.sidebar}
        narrowPane={narrowPane}
        sidebar={
          <AudioBasePanel
            track={track}
            onPatch={patch}
            onSyncScript={() =>
              actions.syncScript.mutate(undefined, { onSuccess: () => toast.show({ message: COPY.synced }), onError: fail })
            }
            syncing={actions.syncScript.isPending}
            disabled={generating}
          />
        }
        content={content}
      />
      <AudioPaneTabs pane={narrowPane} onChange={setNarrowPane} />

      <UseAudioInVideoDialog
        track={track}
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        onLinked={(title) => toast.show({ message: COPY.linked(title) })}
        onError={fail}
      />
      <DeleteAudioTrackDialog
        open={confirmOpen}
        deleting={actions.remove.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() =>
          actions.remove.mutate(undefined, { onSuccess: () => router.push(AUDIO_LIST_HREF), onError: fail })
        }
      />
    </div>
  );
}

/** `/app/studio/voz-y-musica/[trackId]`: voice base on the left; voice, music, effects, mix, captions and versions on the right. */
export function AudioWorkspace({ trackId }: { trackId: string }) {
  const detail = useAudioTrackDetail(trackId);
  if (detail.isLoading) return <Skeleton variant="block" height="70vh" />;
  if (!detail.data) {
    return (
      <StatusPage icon={<HiOutlineMicrophone />} title={COPY.notFound} description={COPY.notFoundDescription}>
        <Button asChild variant="secondary">
          <Link href={AUDIO_LIST_HREF}>{COPY.backToList}</Link>
        </Button>
      </StatusPage>
    );
  }
  return (
    <ToastProvider>
      <Workshop track={detail.data} />
    </ToastProvider>
  );
}
