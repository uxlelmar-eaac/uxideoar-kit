'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { HiArrowLeft, HiEllipsisVertical, HiOutlineFilm } from 'react-icons/hi2';
import {
  Banner,
  Button,
  HeaderBar,
  IconButton,
  MenuButton,
  Modal,
  Skeleton,
  SplitView,
  StatusPage,
  ToastProvider,
  useToast,
  type SplitViewPane,
} from '@/common/ui';
import type { PublishPlatform, VideoDetail, VideoPatch } from '../api/videos.api';
import { useVideoActions, useVideoDetail, useVideoRenders, useVideoTimeline } from '../hooks/useVideo';
import { useVideoDraft, type VideoDraftPatch } from '../hooks/useVideoDraft';
import { VIDEO_LIST_HREF, VIDEO_STATUS_LABEL } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { VideoAvatarView } from './VideoAvatarView';
import { VideoBasePanel } from './VideoBasePanel';
import { VideoBrandView } from './VideoBrandView';
import { VideoCaptionsView } from './VideoCaptionsView';
import { VideoCoverView } from './VideoCoverView';
import { VideoCutsView } from './VideoCutsView';
import { VideoFormatsView } from './VideoFormatsView';
import { VideoMontageView } from './VideoMontageView';
import { VideoPublishView } from './VideoPublishView';
import { VideoRenderView } from './VideoRenderView';
import { VideoPaneTabs, VideoViewSwitcher, isVideoView, type VideoView } from './VideoWorkspaceNav';

const COPY = {
  back: 'Volver a Videos',
  render: 'Renderizar',
  seeRender: 'Ver el detalle',
  rendering: 'Encolando…',
  menu: 'Más acciones',
  openProject: 'Abrir el proyecto',
  remove: 'Borrar video',
  removeTitle: '¿Borrar este video?',
  removeBody: 'Se borran sus ajustes y cortes. Los renders ya hechos quedan en Renders sueltos.',
  cancel: 'Cancelar',
  confirmRemove: 'Borrar',
  sidebar: 'Base del video',
  saving: 'Guardando…',
  unsaved: 'Cambios sin guardar',
  saved: 'Cambios guardados',
  queued: (count: number) => (count === 1 ? 'Render en cola' : `${count} renders en cola`),
  noFormats: 'Elige al menos un formato antes de renderizar.',
  coverReady: 'Portada generada y guardada en tu biblioteca.',
  publishReady: (platform: string) => `Texto para ${platform} listo: revísalo antes de publicar.`,
  failed: 'El último render falló. Revisa el detalle en Render y vuelve a intentarlo.',
  notFound: 'No encontramos este video',
  notFoundDescription: 'Puede que lo hayas borrado o que pertenezca a otra cuenta.',
  backToList: 'Ver mis videos',
  shortcuts: 'Ctrl+Enter renderiza · Ctrl+S guarda',
  project: (title: string) => `De «${title}»`,
};

function useViewParam(): [VideoView, (view: VideoView) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get('vista');
  const view: VideoView = isVideoView(raw) ? raw : 'montage';
  const setView = useCallback(
    (next: VideoView) => {
      const query = new URLSearchParams(params.toString());
      if (next === 'montage') query.delete('vista');
      else query.set('vista', next);
      const suffix = query.toString();
      router.replace(suffix ? `${pathname}?${suffix}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );
  return [view, setView];
}

function Workshop({ video: server }: { video: VideoDetail }) {
  const router = useRouter();
  const toast = useToast();
  const actions = useVideoActions(server.id);
  const renders = useVideoRenders(server.id);
  const [view, setView] = useViewParam();
  const [narrowPane, setNarrowPane] = useState<SplitViewPane>('content');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const timeline = useVideoTimeline(server.id, view === 'cuts');

  const fail = useCallback((error: Error) => toast.show({ message: error.message }), [toast]);
  const done = useCallback((message: string) => toast.show({ message }), [toast]);
  const save = useCallback(
    async (patch: VideoDraftPatch) => {
      try {
        await actions.update.mutateAsync(patch);
      } catch (error) {
        fail(error as Error);
        throw error;
      }
    },
    [actions.update, fail],
  );
  const { draft: video, edit, flush, saveState } = useVideoDraft(server, save);

  const source = async (patch: VideoPatch) => {
    await flush();
    actions.update.mutate(patch, { onError: fail });
  };

  const queueing = actions.render.isPending;
  const render = async (formats?: string[]) => {
    if (queueing) return;
    if (video.formats.length === 0 && !formats?.length) {
      done(COPY.noFormats);
      setView('formats');
      return;
    }
    await flush();
    actions.render.mutate(formats, {
      onSuccess: (jobs) => {
        done(COPY.queued(jobs.length));
        setView('render');
      },
      onError: fail,
    });
  };

  const saveNow = async () => {
    const pending = saveState !== 'saved';
    await flush();
    if (pending) done(COPY.saved);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void render();
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveNow();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const jobs = renders.data ?? [];
  const rendering = video.status === 'rendering' || queueing;
  const generatingPlatform = actions.generatePublish.isPending
    ? (actions.generatePublish.variables ?? null)
    : null;
  const saveLabel = saveState === 'saving' ? COPY.saving : saveState === 'unsaved' ? COPY.unsaved : null;
  const subtitle = [saveLabel ?? VIDEO_STATUS_LABEL[video.status], video.project ? COPY.project(video.project.title) : null]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <div className={styles.contentPane}>
      <VideoViewSwitcher view={view} onChange={setView} />
      <div className={styles.view}>
        <div className={styles.stack}>
          {video.status === 'failed' && view !== 'render' && (
            <Banner
              tone="error"
              action={
                <Button size="sm" variant="secondary" onClick={() => setView('render')}>
                  {COPY.seeRender}
                </Button>
              }
            >
              {COPY.failed}
            </Banner>
          )}
          {view === 'montage' && <VideoMontageView video={video} />}
          {view === 'formats' && <VideoFormatsView video={video} onEdit={edit} disabled={false} />}
          {view === 'captions' && (
            <VideoCaptionsView video={video} />
          )}
          {view === 'avatar' && <VideoAvatarView renders={jobs} onDone={done} onError={fail} />}
          {view === 'cover' && (
            <VideoCoverView
              video={video}
              renders={jobs}
              onEdit={edit}
              onGenerate={(prompt) =>
                void flush().then(() =>
                  actions.generateCover.mutate(prompt, { onSuccess: () => done(COPY.coverReady), onError: fail }),
                )
              }
              generating={actions.generateCover.isPending}
              onError={fail}
              disabled={false}
            />
          )}
          {view === 'brand' && (
            <VideoBrandView video={video} onSource={(patch) => void source(patch)} onDone={done} onError={fail} disabled={false} />
          )}
          {view === 'render' && (
            <VideoRenderView
              video={video}
              renders={jobs}
              loading={renders.isLoading}
              onRender={(formats) => void render(formats)}
              queueing={queueing}
              onError={fail}
              onEdit={edit}
              disabled={false}
            />
          )}
          {view === 'cuts' && (
            <VideoCutsView
              video={video}
              renders={jobs}
              actions={actions}
              durationMs={timeline.data?.durationMs ?? null}
              onDone={done}
              onError={fail}
              disabled={false}
            />
          )}
          {view === 'publish' && (
            <VideoPublishView
              video={video}
              onEdit={edit}
              onGenerate={(platform: PublishPlatform) =>
                void flush().then(() =>
                  actions.generatePublish.mutate(platform, {
                    onSuccess: () => done(COPY.publishReady(platform)),
                    onError: fail,
                  }),
                )
              }
              generatingPlatform={generatingPlatform}
              onDone={done}
              disabled={false}
            />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <HeaderBar
        title={video.title}
        subtitle={subtitle}
        busy={rendering || saveState === 'saving'}
        titleAlign="start"
        start={<IconButton aria-label={COPY.back} icon={<HiArrowLeft />} onClick={() => router.push(VIDEO_LIST_HREF)} />}
        end={
          <>
            <Button
              onClick={() => void render()}
              loading={queueing}
              loadingLabel={COPY.rendering}
              iconStart={<HiOutlineFilm />}
              title={COPY.shortcuts}
            >
              {COPY.render}
            </Button>
            <MenuButton
              label={COPY.menu}
              icon={<HiEllipsisVertical size={20} />}
              items={[
                ...(video.project
                  ? [
                      {
                        label: COPY.openProject,
                        onSelect: () => router.push(`/app/studio/${encodeURIComponent(video.project!.id)}?etapa=video`),
                      },
                    ]
                  : []),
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
          <VideoBasePanel
            video={video}
            onEdit={edit}
            onSource={(patch) => void source(patch)}
            onRerender={() => void render()}
            rendering={queueing}
            disabled={false}
          />
        }
        content={content}
      />
      <VideoPaneTabs pane={narrowPane} onChange={setNarrowPane} />

      <Modal
        open={confirmOpen}
        title={COPY.removeTitle}
        description={COPY.removeBody}
        size="sm"
        onClose={() => setConfirmOpen(false)}
        dismissible={!actions.remove.isPending}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={actions.remove.isPending}>
              {COPY.cancel}
            </Button>
            <Button
              variant="danger"
              loading={actions.remove.isPending}
              onClick={() => actions.remove.mutate(undefined, { onSuccess: () => router.push(VIDEO_LIST_HREF), onError: fail })}
            >
              {COPY.confirmRemove}
            </Button>
          </>
        }
      >
        {null}
      </Modal>
    </div>
  );
}

/** `/app/studio/videos/[videoId]`: sources and look on the left; the eight tools on the right. */
export function VideoWorkspace({ videoId }: { videoId: string }) {
  const detail = useVideoDetail(videoId);
  if (detail.isLoading) return <Skeleton variant="block" height="70vh" />;
  if (!detail.data) {
    return (
      <StatusPage icon={<HiOutlineFilm />} title={COPY.notFound} description={COPY.notFoundDescription}>
        <Button asChild variant="secondary">
          <Link href={VIDEO_LIST_HREF}>{COPY.backToList}</Link>
        </Button>
      </StatusPage>
    );
  }
  return (
    <ToastProvider>
      <Workshop video={detail.data} />
    </ToastProvider>
  );
}
