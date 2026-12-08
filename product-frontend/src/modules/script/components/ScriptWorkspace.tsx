'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import {
  HiArrowLeft,
  HiEllipsisVertical,
  HiOutlineDocumentText,
  HiOutlineSparkles,
} from 'react-icons/hi2';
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
import { getResearch } from '@/modules/research/api/research.api';
import { researchKeys } from '@/modules/research/hooks/useResearch';
import { RunActivity, type RunActivityCopy } from '@/modules/research/components/RunActivity';
import { useCreateAudioTrack } from '@/modules/audio/hooks/useAudioTrack';
import { audioTrackHref } from '@/modules/audio/lib/audioLabels';
import { getScriptMarkdown, type ScriptDetail, type ScriptPatch } from '../api/scripts.api';
import { useAutosavedBlocks } from '../hooks/useAutosavedBlocks';
import { useScriptActions, useScriptDetail } from '../hooks/useScript';
import { downloadMarkdown, slugOf } from '../lib/scriptExport';
import { SCRIPT_LIST_HREF, SCRIPT_STATUS_LABEL, toNarration } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';
import { ScriptBasePanel } from './ScriptBasePanel';
import { ScriptBlockEditor } from './ScriptBlockEditor';
import { ScriptChatView } from './ScriptChatView';
import { ScriptPublishView } from './ScriptPublishView';
import { ScriptReviewView } from './ScriptReviewView';
import { ScriptTeleprompter } from './ScriptTeleprompter';
import { ScriptVersionsView } from './ScriptVersionsView';
import { ScriptPaneTabs, ScriptViewSwitcher, type WorkspaceView } from './ScriptWorkspaceNav';
import { DeleteScriptDialog } from './DeleteScriptDialog';
import { UseInScriptDialog } from './UseInScriptDialog';

const ACTIVITY_COPY: Partial<RunActivityCopy> = {
  live: 'Lo que está haciendo la IA',
  starting: 'Preparando el guion…',
  last: (count: number) => `Registro de la última escritura (${count} pasos)`,
};

const COPY = {
  back: 'Volver a Guion',
  write: 'Escribir con IA',
  rewriteAll: 'Reescribir todo',
  writing: 'Escribiendo…',
  menu: 'Más acciones',
  useInVideo: 'Usar en un video',
  makeAudio: 'Crear voz y música',
  syncVideos: 'Actualizar videos con este guion',
  saveVersion: 'Guardar versión',
  export: 'Exportar .md',
  remove: 'Borrar guion',
  sidebar: 'Base del guion',
  saving: 'Guardando…',
  saved: 'Guardado',
  unsaved: 'Cambios sin guardar',
  fromResearch: (title: string) => `De «${title}»`,
  notFound: 'No encontramos este guion',
  notFoundDescription: 'Puede que lo hayas borrado o que pertenezca a otra cuenta.',
  backToList: 'Ver mis guiones',
  versionSaved: 'Versión guardada',
  linked: (title: string) => `«${title}» ahora narra este guion`,
  synced: (count: number) => (count === 1 ? 'Video actualizado' : `${count} videos actualizados`),
  fallback: 'Tu suscripción falló; el guion se escribió con tu llave de API.',
  written: 'Guion escrito. La versión anterior quedó en Versiones.',
  shortcuts: 'Ctrl+Enter escribe · Ctrl+S guarda una versión',
};

function Workshop({ script }: { script: ScriptDetail }) {
  const router = useRouter();
  const toast = useToast();
  const actions = useScriptActions(script.id);
  const [view, setView] = useState<WorkspaceView>('editor');
  const [narrowPane, setNarrowPane] = useState<SplitViewPane>('content');
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const createAudio = useCreateAudioTrack();

  const fail = useCallback((error: Error) => toast.show({ message: error.message }), [toast]);
  const { blocks, edit, apply, flush, saveState } = useAutosavedBlocks(script, fail);

  const researchId = script.research?.id ?? null;
  const research = useQuery({
    queryKey: researchKeys.detail(researchId ?? ''),
    queryFn: () => getResearch(researchId!),
    enabled: Boolean(researchId),
  });
  const facts = research.data?.brief?.facts ?? [];

  const writing = actions.draft.isPending || script.status === 'WRITING';
  const hasText = Boolean(toNarration(blocks));

  const patchBase = (patch: ScriptPatch) => actions.update.mutate(patch, { onError: fail });

  const draft = async () => {
    if (writing) return;
    await flush();
    actions.draft.mutate(undefined, {
      onSuccess: (result) => {
        setView('editor');
        toast.show({ message: result.notice === 'subscription_fallback' ? COPY.fallback : COPY.written });
      },
      onError: fail,
    });
  };

  const saveVersion = async () => {
    await flush();
    actions.saveVersion.mutate(undefined, {
      onSuccess: () => toast.show({ message: COPY.versionSaved }),
      onError: fail,
    });
  };

  const syncProjects = async () => {
    setSyncing(true);
    try {
      await flush();
      for (const project of script.projects) await actions.link.mutateAsync(project.id);
      toast.show({ message: COPY.synced(script.projects.length) });
    } catch (error) {
      fail(error as Error);
    } finally {
      setSyncing(false);
    }
  };

  const exportMarkdown = async () => {
    try {
      await flush();
      const { markdown } = await getScriptMarkdown(script.id);
      downloadMarkdown(`${slugOf(script.title)}.md`, markdown);
    } catch (error) {
      fail(error as Error);
    }
  };

  const goToBlock = (blockId: string) => {
    setView('editor');
    setNarrowPane('content');
    setFocusBlockId(blockId);
    window.setTimeout(() => setFocusBlockId(null), 1600);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void draft();
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveVersion();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const saveLabel = saveState === 'saving' ? COPY.saving : saveState === 'unsaved' ? COPY.unsaved : COPY.saved;
  const subtitle = [
    writing ? SCRIPT_STATUS_LABEL.WRITING : saveLabel,
    script.research ? COPY.fromResearch(script.research.title) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <div className={styles.contentPane}>
      <ScriptViewSwitcher view={view} onChange={setView} />
      <div className={styles.view}>
        <div className={styles.stack}>
          {script.lastError && !writing && (
            <Banner tone={script.status === 'FAILED' ? 'error' : 'warning'}>{script.lastError}</Banner>
          )}
          {(writing || view === 'editor') && (
            <RunActivity steps={script.progress ?? []} running={writing} copy={ACTIVITY_COPY} flush />
          )}
          {view === 'editor' && (
            <ScriptBlockEditor
              blocks={blocks}
              onChange={edit}
              onApply={(next, label) => apply(next, label, 'rewrite')}
              onRewrite={async (input) => {
                await flush();
                return actions.rewrite.mutateAsync({ ...input, tone: script.tone });
              }}
              onExtend={() => flush().then(() => actions.extend.mutateAsync())}
              facts={facts}
              allowedFactIds={script.factIds}
              issues={script.review.issues}
              targetSeconds={script.durationSeconds}
              focusBlockId={focusBlockId}
              disabled={writing}
            />
          )}
          {view === 'review' && (
            <ScriptReviewView
              script={script}
              onGoToBlock={goToBlock}
              onAiReview={async () => {
                await flush();
                actions.review.mutate(undefined, { onError: fail });
              }}
              aiReviewing={actions.review.isPending}
              aiError={actions.review.error?.message ?? null}
              aiFix={{
                run: () => void flush().then(() => actions.fix.mutate(undefined, { onError: fail })),
                pending: actions.fix.isPending, error: actions.fix.error?.message ?? null,
                changedCount: actions.fix.data?.changedBlockIds.length ?? null,
              }}
            />
          )}
          {view === 'read' && <ScriptTeleprompter blocks={blocks} />}
          {view === 'publish' && (
            <ScriptPublishView
              script={script}
              onWrite={async () => {
                await flush();
                actions.publish.mutate(undefined, { onError: fail });
              }}
              writing={actions.publish.isPending}
              error={actions.publish.error?.message ?? null}
              onSave={(publish) => actions.update.mutate({ publish }, { onError: fail })}
              saving={actions.update.isPending && Boolean(actions.update.variables?.publish)}
            />
          )}
          {view === 'chat' && (
            <ScriptChatView
              scriptId={script.id}
              blocks={blocks}
              targetSeconds={script.durationSeconds}
              onApply={(next, label) => apply(next, label, 'chat')}
            />
          )}
          {view === 'versions' && <ScriptVersionsView scriptId={script.id} blocks={blocks} onError={fail} />}
        </div>
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <HeaderBar
        title={script.title}
        subtitle={subtitle}
        busy={writing || saveState === 'saving'}
        titleAlign="start"
        start={<IconButton aria-label={COPY.back} icon={<HiArrowLeft />} onClick={() => router.push(SCRIPT_LIST_HREF)} />}
        end={
          <>
            <Button
              onClick={() => void draft()}
              loading={writing}
              loadingLabel={COPY.writing}
              iconStart={<HiOutlineSparkles />}
              title={COPY.shortcuts}
            >
              {hasText ? COPY.rewriteAll : COPY.write}
            </Button>
            <MenuButton
              label={COPY.menu}
              icon={<HiEllipsisVertical size={20} />}
              items={[
                { label: COPY.useInVideo, disabled: !hasText, onSelect: () => setLinkOpen(true) },
                {
                  label: COPY.makeAudio,
                  disabled: !hasText || createAudio.isPending,
                  onSelect: () =>
                    void flush().then(() =>
                      createAudio.mutate(
                        { scriptId: script.id },
                        { onSuccess: (track) => router.push(audioTrackHref(track.id)), onError: fail },
                      ),
                    ),
                },
                {
                  label: COPY.syncVideos,
                  disabled: !hasText || script.projects.length === 0 || syncing,
                  onSelect: () => void syncProjects(),
                },
                { label: COPY.saveVersion, disabled: !hasText, onSelect: () => void saveVersion() },
                { label: COPY.export, disabled: !hasText, onSelect: () => void exportMarkdown() },
                { label: COPY.remove, danger: true, onSelect: () => setConfirmOpen(true) },
              ]}
            />
          </>
        }
      />
      <SplitView
        sidebarLabel={COPY.sidebar}
        narrowPane={narrowPane}
        sidebar={<ScriptBasePanel script={script} research={research.data} onPatch={patchBase} disabled={writing} />}
        content={content}
      />
      <ScriptPaneTabs pane={narrowPane} onChange={setNarrowPane} />

      <UseInScriptDialog
        script={script}
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        onLinked={(title) => toast.show({ message: COPY.linked(title) })}
        onError={fail}
      />
      <DeleteScriptDialog
        open={confirmOpen}
        deleting={actions.remove.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() =>
          actions.remove.mutate(undefined, { onSuccess: () => router.push(SCRIPT_LIST_HREF), onError: fail })
        }
      />
    </div>
  );
}

/** `/app/studio/guion/[scriptId]`: the script base on the left; editor, review, reading, publish, chat and versions on the right. */
export function ScriptWorkspace({ scriptId }: { scriptId: string }) {
  const detail = useScriptDetail(scriptId);
  if (detail.isLoading) return <Skeleton variant="block" height="70vh" />;
  if (!detail.data) {
    return (
      <StatusPage icon={<HiOutlineDocumentText />} title={COPY.notFound} description={COPY.notFoundDescription}>
        <Button asChild variant="secondary">
          <Link href={SCRIPT_LIST_HREF}>{COPY.backToList}</Link>
        </Button>
      </StatusPage>
    );
  }
  return (
    <ToastProvider>
      <Workshop script={detail.data} />
    </ToastProvider>
  );
}
