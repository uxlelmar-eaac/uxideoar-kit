'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import {
  HiArrowLeft,
  HiEllipsisVertical,
  HiOutlineChatBubbleLeftRight,
  HiOutlineDocumentText,
  HiOutlineLightBulb,
  HiOutlineRectangleStack,
  HiOutlineSparkles,
} from 'react-icons/hi2';
import {
  Banner,
  Button,
  HeaderBar,
  IconButton,
  MenuButton,
  Modal,
  SegmentedControl,
  Skeleton,
  SplitView,
  StatusPage,
  ToastProvider,
  useToast,
  type SplitViewPane,
} from '@/common/ui';
import { useCreateScript } from '@/modules/script/hooks/useScript';
import { scriptHref } from '@/modules/script/lib/scriptLabels';
import { getResearchMarkdown, type ResearchDetail } from '../api/research.api';
import { isResearchBusy, useResearchActions, useResearchDetail } from '../hooks/useResearch';
import styles from '../styles/ResearchWorkspace.module.css';
import { AskView } from './AskView';
import { BriefView } from './BriefView';
import { RunActivity } from './RunActivity';
import { SourceReader } from './SourceReader';
import { SourcesSidebar } from './SourcesSidebar';
import { UseInVideoDialog } from './UseInVideoDialog';

type WorkspaceView = 'brief' | 'ask' | 'source';

const LIST_HREF = '/app/studio/investigacion';

const COPY = {
  back: 'Volver a Investigación',
  run: 'Investigar',
  rerun: 'Actualizar',
  running: 'Investigando…',
  menu: 'Más acciones',
  factCheck: 'Verificar hechos',
  useInVideo: 'Usar en un video',
  writeScript: 'Escribir guion',
  export: 'Exportar .md',
  remove: 'Borrar investigación',
  views: 'Vista',
  brief: 'Brief',
  ask: 'Preguntar',
  source: 'Fuente',
  sources: 'Fuentes',
  sidebar: 'Fuentes de la investigación',
  notFound: 'No encontramos esta investigación',
  notFoundDescription: 'Puede que la hayas borrado o que pertenezca a otra cuenta.',
  backToList: 'Ver mis investigaciones',
  factChecked: 'Hechos verificados contra tus fuentes',
  synced: (count: number) => (count === 1 ? 'Video actualizado con este brief' : `${count} videos actualizados con este brief`),
  linked: (title: string) => `Ahora «${title}» usa esta investigación`,
  confirmTitle: '¿Borrar esta investigación?',
  confirmDescription: 'Se borran sus fuentes y su brief. Los videos que la usan conservan su copia.',
  cancel: 'Cancelar',
  confirm: 'Borrar',
  shortcuts: 'Ctrl+K busca · Ctrl+Enter investiga',
};

function downloadMarkdown(filename: string, markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const slugOf = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'investigacion';

function Workshop({ research }: { research: ResearchDetail }) {
  const router = useRouter();
  const toast = useToast();
  const actions = useResearchActions(research.id);
  const createScript = useCreateScript();
  const [view, setView] = useState<WorkspaceView>('brief');
  const [narrowPane, setNarrowPane] = useState<SplitViewPane>('content');
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const fail = (error: Error) => toast.show({ message: error.message });
  const busy = actions.run.isPending || isResearchBusy(research);
  const run = () => {
    if (!busy) actions.run.mutate(undefined, { onError: fail });
  };
  const factCheck = () =>
    actions.factCheck.mutate(undefined, { onSuccess: () => toast.show({ message: COPY.factChecked }), onError: fail });
  const [syncing, setSyncing] = useState(false);
  const syncProjects = async () => {
    setSyncing(true);
    try {
      for (const project of research.projects) await actions.link.mutateAsync(project.id);
      toast.show({ message: COPY.synced(research.projects.length) });
    } catch (error) {
      fail(error as Error);
    } finally {
      setSyncing(false);
    }
  };
  const openSource = (id: string) => {
    setSourceId(id);
    setView('source');
    setNarrowPane('content');
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setNarrowPane('sidebar');
        setSearchOpen(true);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        run();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const exportMarkdown = async () => {
    try {
      const { markdown } = await getResearchMarkdown(research.id);
      downloadMarkdown(`${slugOf(research.title)}.md`, markdown);
    } catch (error) {
      fail(error as Error);
    }
  };

  const content = (
    <div className={styles.contentPane}>
      {research.status === 'FAILED' && research.lastError && <Banner tone="error">{research.lastError}</Banner>}
      <RunActivity steps={research.progress ?? []} running={research.status === 'RUNNING'} />
      <div className={styles.switcher}>
        <SegmentedControl<WorkspaceView>
          label={COPY.views}
          hideLabel
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'brief', label: COPY.brief, icon: <HiOutlineLightBulb /> },
            { value: 'ask', label: COPY.ask, icon: <HiOutlineChatBubbleLeftRight /> },
            { value: 'source', label: COPY.source, icon: <HiOutlineDocumentText /> },
          ]}
        />
      </div>
      <div className={styles.view}>
        {view === 'brief' && (
          <BriefView
            research={research}
            running={busy}
            onRun={run}
            onCite={openSource}
            onSave={(patch) => actions.update.mutate(patch, { onError: fail })}
            onFactCheck={factCheck}
            checking={actions.factCheck.isPending}
            onSyncProjects={syncProjects}
            syncing={syncing}
          />
        )}
        {view === 'ask' && <AskView research={research} onCite={openSource} />}
        {view === 'source' && <SourceReader researchId={research.id} sourceId={sourceId} />}
      </div>
    </div>
  );

  const bottomTabs: Array<{ id: string; label: string; icon: React.ReactNode; active: boolean; select: () => void }> = [
    {
      id: 'sources',
      label: COPY.sources,
      icon: <HiOutlineRectangleStack />,
      active: narrowPane === 'sidebar',
      select: () => setNarrowPane('sidebar'),
    },
    ...(['brief', 'ask'] as const).map((target) => ({
      id: target,
      label: COPY[target],
      icon: target === 'brief' ? <HiOutlineLightBulb /> : <HiOutlineChatBubbleLeftRight />,
      active: narrowPane === 'content' && view === target,
      select: () => {
        setView(target);
        setNarrowPane('content');
      },
    })),
  ];

  return (
    <div className={styles.page}>
      <HeaderBar
        title={research.title}
        subtitle={
          research.question.trim().startsWith(research.title.replace(/…$/, '').trim()) ? undefined : research.question
        }
        busy={busy}
        titleAlign="start"
        start={
          <IconButton
            aria-label={COPY.back}
            icon={<HiArrowLeft />}
            onClick={() => router.push(LIST_HREF)}
          />
        }
        end={
          <>
            <Button
              onClick={run}
              loading={busy}
              loadingLabel={COPY.running}
              iconStart={<HiOutlineSparkles />}
              title={COPY.shortcuts}
            >
              {research.brief ? COPY.rerun : COPY.run}
            </Button>
            <MenuButton
              label={COPY.menu}
              icon={<HiEllipsisVertical size={20} />}
              items={[
                {
                  label: COPY.factCheck,
                  disabled: !research.brief?.facts.length || busy || actions.factCheck.isPending,
                  onSelect: factCheck,
                },
                {
                  label: COPY.writeScript,
                  disabled: !research.brief || busy || createScript.isPending,
                  onSelect: () =>
                    createScript.mutate(
                      { researchId: research.id, angleId: research.chosenAngleId ?? undefined },
                      { onSuccess: (script) => router.push(scriptHref(script.id)), onError: fail },
                    ),
                },
                { label: COPY.useInVideo, onSelect: () => setLinkOpen(true) },
                { label: COPY.export, disabled: !research.brief, onSelect: () => void exportMarkdown() },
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
          <SourcesSidebar
            research={research}
            selectedSourceId={view === 'source' ? sourceId : null}
            onSelectSource={openSource}
            searchOpen={searchOpen}
            onSearchOpenChange={setSearchOpen}
          />
        }
        content={content}
      />
      <nav className={styles.bottomBar} aria-label={COPY.views}>
        {bottomTabs.map((tab) => (
          <Button
            key={tab.id}
            variant="ghost"
            className={styles.bottomTab}
            aria-current={tab.active}
            iconStart={tab.icon}
            onClick={tab.select}
          >
            {tab.label}
          </Button>
        ))}
      </nav>

      <UseInVideoDialog
        research={research}
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        onLinked={(title) => toast.show({ message: COPY.linked(title) })}
        onError={fail}
      />
      <Modal
        open={confirmOpen}
        size="sm"
        title={COPY.confirmTitle}
        description={COPY.confirmDescription}
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              {COPY.cancel}
            </Button>
            <Button
              variant="danger"
              loading={actions.remove.isPending}
              onClick={() => actions.remove.mutate(undefined, { onSuccess: () => router.push(LIST_HREF), onError: fail })}
            >
              {COPY.confirm}
            </Button>
          </>
        }
      >
        {null}
      </Modal>
    </div>
  );
}

/** `/app/studio/investigacion/[researchId]`: sources on the left, brief / ask / source on the right. */
export function ResearchWorkspace({ researchId }: { researchId: string }) {
  const detail = useResearchDetail(researchId);
  if (detail.isLoading) return <Skeleton variant="block" height="70vh" />;
  if (!detail.data) {
    return (
      <StatusPage icon={<HiOutlineDocumentText />} title={COPY.notFound} description={COPY.notFoundDescription}>
        <Button asChild variant="secondary">
          <Link href={LIST_HREF}>{COPY.backToList}</Link>
        </Button>
      </StatusPage>
    );
  }
  return (
    <ToastProvider>
      <Workshop research={detail.data} />
    </ToastProvider>
  );
}
