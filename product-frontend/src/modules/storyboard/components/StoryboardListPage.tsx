'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { HiChevronRight, HiOutlineArchiveBox, HiOutlinePhoto } from 'react-icons/hi2';
import {
  ActionRow,
  BoxedList,
  Button,
  ExpanderRow,
  Input,
  SegmentedControl,
  Select,
  Skeleton,
  StatusPage,
} from '@/common/ui';
import { useAudioTrackList } from '@/modules/audio/hooks/useAudioTrack';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { useScriptList } from '@/modules/script/hooks/useScript';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import { isImageAsset } from '@/modules/studio/lib/sceneAssets';
import { deleteStoryboard, syncStoryboardScript } from '../api/storyboards.api';
import { storyboardKeys, useCreateStoryboard, useStoryboardList } from '../hooks/useStoryboard';
import { storyboardHref, storyboardSubtitle } from '../lib/storyboardLabels';
import styles from '../styles/Storyboard.module.css';
import { StoryboardStillGroups } from './StoryboardStillGroups';

type Source = 'script' | 'track';

const BLANK = '';

const COPY = {
  title: 'Escenas',
  heading: 'Crear desde',
  source: 'Origen',
  sources: { script: 'Un guion', track: 'Una pista de voz' } satisfies Record<Source, string>,
  pickScript: 'Elige un guion',
  pickTrack: 'Elige una pista',
  titleLabel: 'Título (opcional)',
  titlePlaceholder: 'Ej. Escenas del ajolote',
  start: 'Crear guion gráfico',
  starting: 'Creando…',
  noScripts: 'Aún no tienes guiones con texto.',
  openScripts: 'Escribir un guion',
  noTracks: 'Aún no tienes pistas de voz.',
  openTracks: 'Crear una pista',
  mine: 'Tus guiones gráficos',
  legacy: 'En tus proyectos',
  legacyHint: 'Videos con guion que aún no tienen guion gráfico; crea uno con sus escenas',
  create: 'Crear guion gráfico',
  noLegacy: 'Todos tus videos con guion ya tienen guion gráfico, o aún no tienen guion.',
  emptyTitle: 'Todavía no hay guiones gráficos',
  emptyDescription:
    'Elige un guion o una pista de voz: el taller lo parte en escenas, ilustra cada una y las sincroniza con la narración.',
  loadError: 'No se pudieron cargar tus guiones gráficos.',
  needSource: 'Elige de dónde salen las escenas.',
  emptyPlace: 'No hay guiones gráficos en esta carpeta.',
  noun: 'guion gráfico',
  refresh: 'Actualizar desde el guion',
  refreshDone: 'Escenas actualizadas con los cambios del guion.',
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

function ProjectRows() {
  const [expanded, setExpanded] = useState(false);
  const projects = useQuery({
    queryKey: ['studio-projects', 'without-storyboard'],
    queryFn: async () =>
      (await listStudioProjects())
        .filter((project) => project.scriptId && !project.storyboardId)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    enabled: expanded,
    staleTime: 60_000,
  });
  const create = useCreateStoryboard();
  const router = useRouter();
  return (
    <ExpanderRow
      title={COPY.legacy}
      subtitle={COPY.legacyHint}
      prefix={<HiOutlineArchiveBox size={20} />}
      onFirstExpand={() => setExpanded(true)}
    >
      {projects.isLoading && <ActionRow title={<Skeleton width="12rem" />} />}
      {projects.data?.length === 0 && <ActionRow title={COPY.noLegacy} />}
      {projects.data?.map((project) => (
        <ActionRow
          key={project.id}
          title={project.title}
          subtitle={formatDate(project.updatedAt)}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={create.isPending && create.variables?.projectId === project.id}
              onClick={() =>
                create.mutate({ projectId: project.id }, { onSuccess: (board) => router.push(storyboardHref(board.id)) })
              }
            >
              {COPY.create}
            </Button>
          }
        />
      ))}
    </ExpanderRow>
  );
}

function Cover({ url }: { url: string | null }) {
  return <span className={styles.cover}>{url ? <img alt="" src={url} loading="lazy" /> : <HiOutlinePhoto aria-hidden />}</span>;
}

/** `/app/studio/escenas`: start a storyboard from a script or a voice track, the user's storyboards, stills and projects without one. */
export function StoryboardListPage() {
  const router = useRouter();
  const list = useStoryboardList();
  const scripts = useScriptList();
  const tracks = useAudioTrackList();
  const assets = useStudioAssets(true);
  const create = useCreateStoryboard();
  const [source, setSource] = useState<Source>('script');
  const [sourceId, setSourceId] = useState<string>(BLANK);
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const usableScripts = (scripts.data ?? []).filter((script) => script.wordCount > 0);
  const options =
    source === 'script'
      ? usableScripts.map((script) => ({ value: script.id, label: script.title }))
      : (tracks.data ?? []).map((track) => ({ value: track.id, label: track.title }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!sourceId) {
      setFormError(COPY.needSource);
      return;
    }
    setFormError(null);
    create.mutate(
      { ...(source === 'script' ? { scriptId: sourceId } : { audioTrackId: sourceId }), title: title.trim() || undefined },
      { onSuccess: (board) => router.push(storyboardHref(board.id)) },
    );
  };

  const items = list.data ?? [];
  const library = useLibraryView('storyboards', items, storyboardKeys.list());
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={create.isPending} />
      <div className={styles.clamp}>
        <form className={styles.start} onSubmit={submit}>
          <h2 className={styles.heading}>{COPY.heading}</h2>
          <SegmentedControl<Source>
            label={COPY.source}
            hideLabel
            size="sm"
            value={source}
            onChange={(next) => {
              setSource(next);
              setSourceId(BLANK);
            }}
            options={(['script', 'track'] as const).map((value) => ({ value, label: COPY.sources[value] }))}
          />
          <Select
            id="storyboard-source"
            label={COPY.sources[source]}
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            options={[{ value: BLANK, label: source === 'script' ? COPY.pickScript : COPY.pickTrack }, ...options]}
          />
          {source === 'script' && scripts.isSuccess && usableScripts.length === 0 && (
            <p className={styles.hint}>
              {COPY.noScripts} <Link href="/app/studio/guion">{COPY.openScripts}</Link>
            </p>
          )}
          {source === 'track' && tracks.isSuccess && tracks.data.length === 0 && (
            <p className={styles.hint}>
              {COPY.noTracks} <Link href="/app/studio/voz-y-musica">{COPY.openTracks}</Link>
            </p>
          )}
          <div className={styles.startRow}>
            <Input
              label={COPY.titleLabel}
              value={title}
              maxLength={120}
              placeholder={COPY.titlePlaceholder}
              onChange={(event) => setTitle(event.target.value)}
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
          <StatusPage compact icon={<HiOutlinePhoto />} title={COPY.emptyTitle} description={COPY.emptyDescription} />
        )}
        {items.length > 0 && <LibraryFolderBar view={library} />}
        <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
        {library.visible.length > 0 && (
          <BoxedList title={COPY.mine}>
            {library.visible.map((board) => (
              <ActionRow
                key={board.id}
                href={storyboardHref(board.id)}
                linkAs={Link}
                prefix={<Cover url={board.coverUrl} />}
                title={board.title}
                subtitle={`${storyboardSubtitle(board)} · ${formatDate(board.updatedAt)}`}
                suffix={
                  <>
                    <LibraryItemActions
                      view={library}
                      item={board}
                      noun={COPY.noun}
                      remove={deleteStoryboard}
                      extras={[
                        {
                          label: COPY.refresh,
                          success: COPY.refreshDone,
                          run: () => syncStoryboardScript(board.id),
                          disabled: !board.script,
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
        <StoryboardStillGroups
          stills={(assets.data ?? []).filter(isImageAsset)}
          storyboardOrder={items.map((board) => board.id)}
          isLoading={assets.isLoading}
        />
        <BoxedList>
          <ProjectRows />
        </BoxedList>
      </div>
    </div>
  );
}
