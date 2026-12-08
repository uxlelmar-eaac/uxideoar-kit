'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HiArrowLeft, HiEllipsisVertical, HiOutlinePhoto, HiOutlineSparkles } from 'react-icons/hi2';
import {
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
import type { IllustrateMode } from '@/modules/studio/api/studio-projects.api';
import type { SceneImagesGenerator } from '@/modules/studio/components/scenes/SceneImagePanel';
import SceneTimeline from '@/modules/studio/components/scenes/SceneTimeline';
import { useAudioDuration } from '@/modules/studio/hooks/useAudioDuration';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import { scenesCopy } from '@/modules/studio/i18n/scenes.es';
import { distributablePhotoIds, sceneBackgroundAssets } from '@/modules/studio/lib/sceneAssets';
import { sceneSecondsFor } from '@/modules/studio/lib/sceneTiming';
import { filledScenes } from '@/modules/studio/lib/studioScene';
import { getVideoFormat } from '@/modules/studio/lib/videoFormats';
import { visualStyleChoiceOf } from '@/modules/studio/lib/visualStyles';
import { generateStoryboardSceneImages, type StoryboardDetail, type StoryboardPatch } from '../api/storyboards.api';
import { useStoryboardActions, useStoryboardDetail } from '../hooks/useStoryboard';
import { useStoryboardScenes } from '../hooks/useStoryboardScenes';
import { STORYBOARD_LIST_HREF } from '../lib/storyboardLabels';
import styles from '../styles/Storyboard.module.css';
import { StoryboardBasePanel } from './StoryboardBasePanel';
import { DeleteStoryboardDialog, UseStoryboardInVideoDialog } from './StoryboardDialogs';
import { StoryboardScenesView } from './StoryboardScenesView';
import { StoryboardVersionsView } from './StoryboardVersionsView';
import { StoryboardPaneTabs, StoryboardViewSwitcher, type StoryboardView } from './StoryboardWorkspaceNav';

const STILLS_KEY = ['studio-library', 'assets'] as const;

const COPY = {
  back: 'Volver a Escenas',
  illustrate: (missing: number) => `Ilustrar las que faltan (${missing})`,
  illustrating: 'Ilustrando…',
  menu: 'Más acciones',
  useInVideo: 'Usar en un video',
  regenerateAll: 'Regenerar todas',
  distributePhotos: 'Repartir fotos',
  saveVersion: 'Guardar versión',
  remove: 'Borrar guion gráfico',
  sidebar: 'Base del guion gráfico',
  fromScript: (title: string) => `De «${title}»`,
  illustrated: (count: number, total: number) => `${count}/${total} con imagen`,
  notFound: 'No encontramos este guion gráfico',
  notFoundDescription: 'Puede que lo hayas borrado o que pertenezca a otra cuenta.',
  backToList: 'Ver mis guiones gráficos',
  versionSaved: 'Versión guardada',
  linked: (title: string) => `«${title}» ahora usa estas escenas`,
  synced: 'Escenas actualizadas con el guion. La versión anterior quedó en Versiones.',
  restored: 'Versión restaurada',
  shortcuts: 'Ctrl+Enter ilustra las que faltan · Ctrl+S guarda una versión',
};

function Workshop({ storyboard }: { storyboard: StoryboardDetail }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const actions = useStoryboardActions(storyboard.id);
  const [view, setView] = useState<StoryboardView>('scenes');
  const [narrowPane, setNarrowPane] = useState<SplitViewPane>('content');
  const [linkOpen, setLinkOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fail = useCallback((error: Error) => toast.show({ message: error.message }), [toast]);
  const busy = actions.illustrate.isPending || actions.restore.isPending || actions.syncScript.isPending;
  const { mutateAsync: update } = actions.update;
  const save = useCallback((patch: StoryboardPatch) => update(patch), [update]);
  const { scenes, actions: sceneActions, saveStatus, flush } = useStoryboardScenes({ storyboard, save, paused: busy });

  const assets = useStudioAssets(true);
  const backgrounds = useMemo(() => sceneBackgroundAssets(assets.data ?? []), [assets.data]);
  const photoIds = distributablePhotoIds(backgrounds);
  const frame = getVideoFormat(storyboard.formatId);
  const visualStyleId = visualStyleChoiceOf(storyboard.visualStyleId);
  const generateImages = useCallback<SceneImagesGenerator>(
    async (input) => {
      const result = await generateStoryboardSceneImages(storyboard.id, input);
      void queryClient.invalidateQueries({ queryKey: [...STILLS_KEY] });
      return result;
    },
    [storyboard.id, queryClient],
  );

  const narrationUrl = storyboard.narration?.url ?? null;
  const measured = useAudioDuration(narrationUrl);
  const narrationSeconds = storyboard.narration?.durationMs ? storyboard.narration.durationMs / 1000 : measured;
  const filled = useMemo(() => filledScenes(scenes), [scenes]);
  const seconds = useMemo(() => sceneSecondsFor(filled, narrationSeconds), [filled, narrationSeconds]);
  const secondsById = useMemo(() => new Map(filled.map((scene, index) => [scene.id, seconds[index]])), [filled, seconds]);
  const missing = filled.filter((scene) => scene.backgroundId === null).length;

  const illustrate = async (mode: IllustrateMode) => {
    if (busy || filled.length === 0) return;
    if (mode === 'all' && !window.confirm(scenesCopy.regenerateAllConfirm)) return;
    try {
      await flush();
    } catch (error) {
      fail(error as Error);
      return;
    }
    actions.illustrate.mutate(mode, {
      onSuccess: (result) => {
        sceneActions.applyImages(result.storyboard.scenes);
        void queryClient.invalidateQueries({ queryKey: [...STILLS_KEY] });
        toast.show({
          message: result.notice ? scenesCopy.notices[result.notice] : scenesCopy.illustrated(result.generatedCount),
        });
      },
      onError: fail,
    });
  };

  const saveVersion = async () => {
    try {
      await flush();
      await actions.saveVersion.mutateAsync(undefined);
      toast.show({ message: COPY.versionSaved });
    } catch (error) {
      fail(error as Error);
    }
  };

  const syncScript = async () => {
    try {
      await flush();
    } catch (error) {
      fail(error as Error);
      return;
    }
    actions.syncScript.mutate(undefined, {
      onSuccess: (next) => {
        sceneActions.replace(next.scenes);
        toast.show({ message: COPY.synced });
      },
      onError: fail,
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void illustrate('missing');
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveVersion();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const subtitle = [
    scenesCopy.save[saveStatus] || null,
    storyboard.script ? COPY.fromScript(storyboard.script.title) : null,
    COPY.illustrated(filled.length - missing, filled.length),
  ]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <div className={styles.contentPane}>
      <StoryboardViewSwitcher view={view} onChange={setView} />
      <div className={styles.view}>
        {view === 'scenes' && (
          <StoryboardScenesView
            actions={sceneActions}
            assets={backgrounds}
            disabled={busy}
            frame={frame}
            generateImages={generateImages}
            onSelect={setSelectedId}
            scenes={scenes}
            secondsById={secondsById}
            selectedId={selectedId}
            visualStyleId={visualStyleId}
          />
        )}
        {view === 'preview' && (
          <SceneTimeline
            assets={backgrounds}
            disabled={busy}
            lookId={storyboard.lookId ?? undefined}
            narrationUrl={narrationUrl}
            onSelect={(id) => {
              setSelectedId(id);
              setView('scenes');
            }}
            scenes={filled}
            seconds={seconds}
            selectedId={selectedId}
          />
        )}
        {view === 'versions' && (
          <StoryboardVersionsView
            beforeSave={flush}
            disabled={busy}
            onError={fail}
            onRestored={(next) => {
              sceneActions.replace(next.scenes);
              toast.show({ message: COPY.restored });
            }}
            storyboardId={storyboard.id}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className={`${styles.page} ${styles.workshop}`}>
      <HeaderBar
        title={storyboard.title}
        subtitle={subtitle}
        busy={busy || saveStatus === 'saving'}
        titleAlign="start"
        start={<IconButton aria-label={COPY.back} icon={<HiArrowLeft />} onClick={() => router.push(STORYBOARD_LIST_HREF)} />}
        end={
          <>
            <Button
              onClick={() => void illustrate('missing')}
              loading={actions.illustrate.isPending}
              loadingLabel={COPY.illustrating}
              iconStart={<HiOutlineSparkles />}
              disabled={busy || missing === 0}
              title={COPY.shortcuts}
            >
              {COPY.illustrate(missing)}
            </Button>
            <MenuButton
              label={COPY.menu}
              icon={<HiEllipsisVertical size={20} />}
              items={[
                { label: COPY.useInVideo, onSelect: () => setLinkOpen(true) },
                { label: COPY.regenerateAll, disabled: busy || filled.length === 0, onSelect: () => void illustrate('all') },
                {
                  label: COPY.distributePhotos,
                  disabled: busy || photoIds.length === 0 || scenes.length === 0,
                  onSelect: () => sceneActions.distributePhotos(photoIds),
                },
                { label: COPY.saveVersion, disabled: busy, onSelect: () => void saveVersion() },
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
          <StoryboardBasePanel
            storyboard={storyboard}
            onPatch={(patch) => actions.update.mutate(patch, { onError: fail })}
            onSyncScript={() => void syncScript()}
            syncing={actions.syncScript.isPending}
            disabled={busy}
          />
        }
        content={content}
      />
      <StoryboardPaneTabs pane={narrowPane} onChange={setNarrowPane} />

      <UseStoryboardInVideoDialog
        storyboard={storyboard}
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        onLinked={(title) => toast.show({ message: COPY.linked(title) })}
        onError={fail}
        beforeCreate={flush}
      />
      <DeleteStoryboardDialog
        open={confirmOpen}
        deleting={actions.remove.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() =>
          actions.remove.mutate(undefined, { onSuccess: () => router.push(STORYBOARD_LIST_HREF), onError: fail })
        }
      />
    </div>
  );
}

/** `/app/studio/escenas/[storyboardId]`: base on the left; scenes, preview and versions on the right. */
export function StoryboardWorkspace({ storyboardId }: { storyboardId: string }) {
  const detail = useStoryboardDetail(storyboardId);
  if (detail.isLoading) return <Skeleton variant="block" height="70vh" />;
  if (!detail.data) {
    return (
      <StatusPage icon={<HiOutlinePhoto />} title={COPY.notFound} description={COPY.notFoundDescription}>
        <Button asChild variant="secondary">
          <Link href={STORYBOARD_LIST_HREF}>{COPY.backToList}</Link>
        </Button>
      </StatusPage>
    );
  }
  return (
    <ToastProvider>
      <Workshop storyboard={detail.data} />
    </ToastProvider>
  );
}
