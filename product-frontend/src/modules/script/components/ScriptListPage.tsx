'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import {
  HiChevronRight,
  HiOutlineArchiveBox,
  HiOutlineCheckCircle,
  HiOutlineDocumentText,
  HiOutlineExclamationTriangle,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import {
  ActionRow,
  BoxedList,
  Button,
  ExpanderRow,
  Input,
  Select,
  Skeleton,
  Spinner,
  StatusPage,
} from '@/common/ui';
import { useResearchList } from '@/modules/research/hooks/useResearch';
import {
  getProjectArtifactOrNull,
  listStudioProjects,
} from '@/modules/studio/api/studio-projects.api';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { deleteScript, reviewScriptWithAi, type ScriptStatus } from '../api/scripts.api';
import {
  scriptKeys,
  useCreateScript,
  useImportProjectScript,
  useScriptList,
} from '../hooks/useScript';
import { scriptHref, scriptSubtitle } from '../lib/scriptLabels';
import styles from '../styles/ScriptList.module.css';

const LEGACY_PROJECT_LIMIT = 20;
const BLANK = '';

const COPY = {
  title: 'Guion',
  heading: 'Escribe un guion',
  fromResearch: 'Desde la investigación',
  blank: 'Sin investigación (en blanco)',
  titleLabel: 'Tema o título',
  titlePlaceholder: 'Ej. Por qué el ajolote regenera su corazón',
  start: 'Empezar',
  starting: 'Creando…',
  noResearch: 'Aún no tienes investigaciones listas.',
  openResearch: 'Investigar primero',
  mine: 'Tus guiones',
  legacy: 'En tus proyectos',
  legacyHint: 'Guiones escritos dentro de un video; impórtalos para trabajarlos por bloques',
  importAction: 'Importar',
  noLegacy: 'No hay guiones sueltos en tus proyectos.',
  emptyTitle: 'Todavía no hay guiones',
  emptyDescription:
    'Elige una investigación lista: el taller toma su ángulo y sus hechos, escribe gancho, desarrollo y cierre, y cita cada dato.',
  loadError: 'No se pudieron cargar tus guiones.',
  needTitle: 'Escribe un tema o elige una investigación.',
  emptyPlace: 'No hay guiones en esta carpeta.',
  noun: 'guion',
  improve: 'Mejorar con IA (revisar el guion)',
  improveStarted: 'Revisando el guion con IA…',
  improveDone: 'Revisión lista: abre el guion para ver las notas.',
};

const STATUS_ICON: Record<ScriptStatus, React.ReactNode> = {
  DRAFT: <HiOutlinePencilSquare size={20} />,
  WRITING: <Spinner size="sm" />,
  READY: <HiOutlineCheckCircle size={20} />,
  FAILED: <HiOutlineExclamationTriangle size={20} />,
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

interface LegacyScript {
  projectId: string;
  projectTitle: string;
  updatedAt: string;
}

/** Projects with a plain `script.md` that no workshop script narrates yet. */
async function loadLegacyScripts(): Promise<LegacyScript[]> {
  const projects = (await listStudioProjects())
    .filter(project => !project.scriptId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, LEGACY_PROJECT_LIMIT);
  const found = await Promise.all(
    projects.map(async project => {
      const text = (await getProjectArtifactOrNull(project.id, 'script.md'))?.textContent?.trim();
      return text
        ? { projectId: project.id, projectTitle: project.title, updatedAt: project.updatedAt }
        : null;
    }),
  );
  return found.filter((item): item is LegacyScript => item !== null);
}

function LegacyScriptRows() {
  const [expanded, setExpanded] = useState(false);
  const legacy = useQuery({
    queryKey: ['studio-script-library'],
    queryFn: loadLegacyScripts,
    enabled: expanded,
    staleTime: 60_000,
  });
  const importScript = useImportProjectScript();
  const router = useRouter();
  return (
    <ExpanderRow
      title={COPY.legacy}
      subtitle={COPY.legacyHint}
      prefix={<HiOutlineArchiveBox size={20} />}
      onFirstExpand={() => setExpanded(true)}
    >
      {legacy.isLoading && <ActionRow title={<Skeleton width="12rem" />} />}
      {legacy.data?.length === 0 && <ActionRow title={COPY.noLegacy} />}
      {legacy.data?.map(item => (
        <ActionRow
          key={item.projectId}
          title={item.projectTitle}
          subtitle={formatDate(item.updatedAt)}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={importScript.isPending && importScript.variables === item.projectId}
              onClick={() =>
                importScript.mutate(item.projectId, {
                  onSuccess: script => router.push(scriptHref(script.id)),
                })
              }
            >
              {COPY.importAction}
            </Button>
          }
        />
      ))}
    </ExpanderRow>
  );
}

/** `/app/studio/guion`: start a script from a ready research (or blank), the user's scripts and old ones to import. */
export function ScriptListPage() {
  const router = useRouter();
  const list = useScriptList();
  const research = useResearchList();
  const create = useCreateScript();
  const [researchId, setResearchId] = useState<string>(BLANK);
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const readyResearch = (research.data ?? []).filter(item => item.status === 'READY');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed && !researchId) {
      setFormError(COPY.needTitle);
      return;
    }
    setFormError(null);
    create.mutate(
      { title: trimmed || undefined, researchId: researchId || undefined },
      { onSuccess: script => router.push(scriptHref(script.id)) },
    );
  };

  const items = list.data ?? [];
  const library = useLibraryView('scripts', items, scriptKeys.list());
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={create.isPending} />
      <div className={styles.clamp}>
        <form className={styles.start} onSubmit={submit}>
          <h2 className={styles.heading}>{COPY.heading}</h2>
          <Select
            id="script-research"
            label={COPY.fromResearch}
            value={researchId}
            onChange={event => setResearchId(event.target.value)}
            options={[
              { value: BLANK, label: COPY.blank },
              ...readyResearch.map(item => ({ value: item.id, label: item.title })),
            ]}
          />
          {research.isSuccess && readyResearch.length === 0 && (
            <p className={styles.hint}>
              {COPY.noResearch} <Link href="/app/studio/investigacion">{COPY.openResearch}</Link>
            </p>
          )}
          <div className={styles.startRow}>
            <Input
              label={COPY.titleLabel}
              value={title}
              maxLength={120}
              placeholder={COPY.titlePlaceholder}
              onChange={event => setTitle(event.target.value)}
            />
            <Button type="submit" size="lg" loading={create.isPending} loadingLabel={COPY.starting}>
              {COPY.start}
            </Button>
          </div>
          {(formError || create.error) && (
            <p role="alert" className={styles.error}>
              {formError ?? create.error?.message}
            </p>
          )}
        </form>

        {list.isError && (
          <p role="alert" className={styles.error}>
            {COPY.loadError}
          </p>
        )}
        {list.isLoading && <Skeleton variant="block" height="10rem" />}
        {list.isSuccess && items.length === 0 && (
          <StatusPage
            compact
            icon={<HiOutlineDocumentText />}
            title={COPY.emptyTitle}
            description={COPY.emptyDescription}
          />
        )}
        {items.length > 0 && <LibraryFolderBar view={library} />}
        <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
        {library.visible.length > 0 && (
          <BoxedList title={COPY.mine}>
            {library.visible.map(script => (
              <ActionRow
                key={script.id}
                href={scriptHref(script.id)}
                linkAs={Link}
                prefix={STATUS_ICON[script.status]}
                title={script.title}
                subtitle={`${scriptSubtitle(script)} · ${formatDate(script.updatedAt)}`}
                suffix={
                  <>
                    <LibraryItemActions
                      view={library}
                      item={script}
                      noun={COPY.noun}
                      remove={deleteScript}
                      extras={[
                        {
                          label: COPY.improve,
                          started: COPY.improveStarted,
                          success: COPY.improveDone,
                          run: () => reviewScriptWithAi(script.id),
                          // The review needs written blocks; the backend refuses an empty draft.
                          disabled: script.status === 'WRITING' || script.wordCount === 0,
                        },
                      ]}
                    />
                    <HiChevronRight aria-hidden="true" />
                  </>
                }
              />
            ))}
          </BoxedList>
        )}
        <BoxedList>
          <LegacyScriptRows />
        </BoxedList>
      </div>
    </div>
  );
}
