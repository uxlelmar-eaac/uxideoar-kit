'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import {
  HiChevronRight,
  HiOutlineArchiveBox,
  HiOutlineCheckCircle,
  HiOutlineDocumentMagnifyingGlass,
  HiOutlineExclamationTriangle,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, ExpanderRow, Input, Skeleton, Spinner, StatusPage } from '@/common/ui';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { useResearchLibrary } from '@/modules/studio/hooks/useResearchLibrary';
import { deleteResearch, factCheckResearch, type ResearchStatus, runResearch } from '../api/research.api';
import { researchKeys, useCreateResearch, useImportProjectResearch, useResearchList } from '../hooks/useResearch';
import { researchSubtitle } from '../lib/researchLabels';
import styles from '../styles/ResearchList.module.css';

export const researchHref = (id: string) => `/app/studio/investigacion/${id}`;

const COPY = {
  title: 'Investigación',
  questionLabel: '¿Qué quieres investigar?',
  questionPlaceholder: 'Ej. ¿Por qué el ajolote puede regenerar su corazón?',
  start: 'Empezar',
  starting: 'Creando…',
  mine: 'Tus investigaciones',
  legacy: 'En tus proyectos',
  legacyHint: 'Investigaciones escritas dentro de un video; impórtalas para seguir trabajándolas',
  importAction: 'Importar',
  noLegacy: 'No hay investigaciones sueltas en tus proyectos.',
  emptyTitle: 'Empieza con una pregunta',
  emptyDescription:
    'Escribe lo que quieres saber. Después agrega enlaces, videos de YouTube, PDFs o busca en la web; el taller arma un brief con citas.',
  loadError: 'No se pudieron cargar tus investigaciones.',
  emptyPlace: 'No hay investigaciones en esta carpeta.',
  noun: 'investigación',
  refresh: 'Actualizar (leer fuentes y rehacer el brief)',
  refreshStarted: 'Actualizando la investigación…',
  refreshDone: 'Investigación actualizada.',
  improve: 'Mejorar con IA (verificar datos)',
  improveStarted: 'Verificando los datos del brief…',
  improveDone: 'Datos verificados.',
};

const STATUS_ICON: Record<ResearchStatus, React.ReactNode> = {
  DRAFT: <HiOutlinePencilSquare size={20} />,
  RUNNING: <Spinner size="sm" />,
  READY: <HiOutlineCheckCircle size={20} />,
  FAILED: <HiOutlineExclamationTriangle size={20} />,
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

function LegacyResearchRows() {
  const [expanded, setExpanded] = useState(false);
  const library = useResearchLibrary(null, expanded);
  const importResearch = useImportProjectResearch();
  const router = useRouter();
  return (
    <ExpanderRow
      title={COPY.legacy}
      subtitle={COPY.legacyHint}
      prefix={<HiOutlineArchiveBox size={20} />}
      onFirstExpand={() => setExpanded(true)}
    >
      {library.isLoading && <ActionRow title={<Skeleton width="12rem" />} />}
      {library.data?.length === 0 && <ActionRow title={COPY.noLegacy} />}
      {library.data?.map((item) => (
        <ActionRow
          key={item.projectId}
          title={item.projectTitle}
          subtitle={formatDate(item.updatedAt)}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={importResearch.isPending && importResearch.variables === item.projectId}
              onClick={() =>
                importResearch.mutate(item.projectId, { onSuccess: (research) => router.push(researchHref(research.id)) })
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

/** `/app/studio/investigacion`: one question box, the user's research and old project research to import. */
export function ResearchListPage() {
  const router = useRouter();
  const list = useResearchList();
  const create = useCreateResearch();
  const [question, setQuestion] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    create.mutate({ question: trimmed }, { onSuccess: (research) => router.push(researchHref(research.id)) });
  };

  const items = list.data ?? [];
  const library = useLibraryView('research', items, researchKeys.list());
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={create.isPending} />
      <div className={styles.clamp}>
        <form className={styles.ask} onSubmit={submit}>
          <h2 className={styles.askLabel} aria-hidden="true">
            {COPY.questionLabel}
          </h2>
          <div className={styles.askRow}>
            <Input
              label={COPY.questionLabel}
              hideLabel
              className={styles.askInput}
              value={question}
              maxLength={2000}
              placeholder={COPY.questionPlaceholder}
              onChange={(event) => setQuestion(event.target.value)}
            />
            <Button
              type="submit"
              size="lg"
              loading={create.isPending}
              loadingLabel={COPY.starting}
              disabled={!question.trim()}
            >
              {COPY.start}
            </Button>
          </div>
          {create.error && (
            <p role="alert" className={styles.error}>
              {create.error.message}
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
            icon={<HiOutlineDocumentMagnifyingGlass />}
            title={COPY.emptyTitle}
            description={COPY.emptyDescription}
          />
        )}
        {items.length > 0 && <LibraryFolderBar view={library} />}
        <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
        {library.visible.length > 0 && (
          <BoxedList title={COPY.mine}>
            {library.visible.map((research) => (
              <ActionRow
                key={research.id}
                href={researchHref(research.id)}
                linkAs={Link}
                prefix={STATUS_ICON[research.status]}
                title={research.title}
                subtitle={`${researchSubtitle(research)} · ${formatDate(research.updatedAt)}`}
                suffix={
                  <>
                    <LibraryItemActions
                      view={library}
                      item={research}
                      noun={COPY.noun}
                      remove={deleteResearch}
                      extras={[
                        {
                          label: COPY.refresh,
                          started: COPY.refreshStarted,
                          success: COPY.refreshDone,
                          run: () => runResearch(research.id),
                          disabled: research.status === 'RUNNING' || research.sourceCount === 0,
                        },
                        {
                          label: COPY.improve,
                          started: COPY.improveStarted,
                          success: COPY.improveDone,
                          run: () => factCheckResearch(research.id),
                          disabled: research.status !== 'READY',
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
          <LegacyResearchRows />
        </BoxedList>
      </div>
    </div>
  );
}
