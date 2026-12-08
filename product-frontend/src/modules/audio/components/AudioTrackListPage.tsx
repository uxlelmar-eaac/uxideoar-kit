'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import {
  HiChevronRight,
  HiOutlineArchiveBox,
  HiOutlineCheckCircle,
  HiOutlineExclamationTriangle,
  HiOutlineMicrophone,
  HiOutlinePencilSquare,
  HiOutlineUserCircle,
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
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { useScriptList } from '@/modules/script/hooks/useScript';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import { StudioAudioList } from '@/modules/studio/components/StudioLibraryPreview';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import { type AudioTrackStatus, deleteAudioTrack, syncAudioTrackScript } from '../api/audio-tracks.api';
import { audioTrackKeys, useAudioTrackList, useCreateAudioTrack } from '../hooks/useAudioTrack';
import { audioTrackHref, audioTrackSubtitle } from '../lib/audioLabels';
import styles from '../styles/AudioList.module.css';

const BLANK = '';

const COPY = {
  title: 'Voz y música',
  heading: 'Crear desde un guion',
  fromScript: 'Guion',
  pickScript: 'Elige un guion',
  titleLabel: 'Título (opcional)',
  titlePlaceholder: 'Ej. Narración del ajolote',
  start: 'Crear pista',
  starting: 'Creando…',
  noScripts: 'Aún no tienes guiones con bloques.',
  openScripts: 'Escribir un guion',
  mine: 'Tus pistas',
  audios: 'Tus audios',
  noAudios: 'Todavía no hay audios en tu biblioteca.',
  legacy: 'En tus proyectos',
  legacyHint: 'Videos con guion que aún no tienen pista de audio; crea una desde su guion',
  create: 'Crear pista',
  noLegacy: 'Todos tus videos con guion ya tienen pista, o aún no tienen guion.',
  emptyTitle: 'Todavía no hay pistas',
  emptyDescription:
    'Elige un guion: el taller narra cada bloque, propone música por secciones y efectos, y los mezcla con subtítulos exactos.',
  loadError: 'No se pudieron cargar tus pistas.',
  needScript: 'Elige un guion para empezar.',
  voices: 'Biblioteca de voces',
  voicesHint: 'Clona una voz en local y hazla más grave, aguda o rápida; guárdala para reutilizarla',
  emptyPlace: 'No hay pistas en esta carpeta.',
  noun: 'pista',
  refresh: 'Actualizar desde el guion',
  refreshDone: 'Pista actualizada con los cambios del guion.',
};

const STATUS_ICON: Record<AudioTrackStatus, React.ReactNode> = {
  DRAFT: <HiOutlinePencilSquare size={20} />,
  GENERATING: <Spinner size="sm" />,
  READY: <HiOutlineCheckCircle size={20} />,
  FAILED: <HiOutlineExclamationTriangle size={20} />,
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

function ProjectRows() {
  const [expanded, setExpanded] = useState(false);
  const projects = useQuery({
    queryKey: ['studio-projects', 'without-audio'],
    queryFn: async () =>
      (await listStudioProjects())
        .filter((project) => project.scriptId && !project.audioTrackId)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    enabled: expanded,
    staleTime: 60_000,
  });
  const create = useCreateAudioTrack();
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
                create.mutate({ projectId: project.id }, { onSuccess: (track) => router.push(audioTrackHref(track.id)) })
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

/** `/app/studio/voz-y-musica`: start a track from a script, the user's tracks, library audio and projects without one. */
export function AudioTrackListPage() {
  const router = useRouter();
  const list = useAudioTrackList();
  const scripts = useScriptList();
  const assets = useStudioAssets(true);
  const create = useCreateAudioTrack();
  const [scriptId, setScriptId] = useState<string>(BLANK);
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const usableScripts = (scripts.data ?? []).filter((script) => script.wordCount > 0);
  const audios = (assets.data ?? []).filter((asset) => asset.kind === 'AUDIO');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!scriptId) {
      setFormError(COPY.needScript);
      return;
    }
    setFormError(null);
    create.mutate(
      { scriptId, title: title.trim() || undefined },
      { onSuccess: (track) => router.push(audioTrackHref(track.id)) },
    );
  };

  const items = list.data ?? [];
  const library = useLibraryView('audio-tracks', items, audioTrackKeys.list());
  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={create.isPending} />
      <div className={styles.clamp}>
        <form className={styles.start} onSubmit={submit}>
          <h2 className={styles.heading}>{COPY.heading}</h2>
          <Select
            id="audio-script"
            label={COPY.fromScript}
            value={scriptId}
            onChange={(event) => setScriptId(event.target.value)}
            options={[
              { value: BLANK, label: COPY.pickScript },
              ...usableScripts.map((script) => ({ value: script.id, label: script.title })),
            ]}
          />
          {scripts.isSuccess && usableScripts.length === 0 && (
            <p className={styles.hint}>
              {COPY.noScripts} <Link href="/app/studio/guion">{COPY.openScripts}</Link>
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

        <BoxedList>
          <ActionRow
            href="/app/studio/voz-y-musica/voces"
            linkAs={Link}
            prefix={<HiOutlineUserCircle size={20} />}
            title={COPY.voices}
            subtitle={COPY.voicesHint}
            suffix={<HiChevronRight aria-hidden="true" />}
          />
        </BoxedList>

        {list.isError && (
          <p role="alert" className={styles.error}>
            {COPY.loadError}
          </p>
        )}
        {list.isLoading && <Skeleton variant="block" height="10rem" />}
        {list.isSuccess && items.length === 0 && (
          <StatusPage
            compact
            icon={<HiOutlineMicrophone />}
            title={COPY.emptyTitle}
            description={COPY.emptyDescription}
          />
        )}
        {items.length > 0 && <LibraryFolderBar view={library} />}
        <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
        {library.visible.length > 0 && (
          <BoxedList title={COPY.mine}>
            {library.visible.map((track) => (
              <ActionRow
                key={track.id}
                href={audioTrackHref(track.id)}
                linkAs={Link}
                prefix={STATUS_ICON[track.status]}
                title={track.title}
                subtitle={`${audioTrackSubtitle(track)} · ${formatDate(track.updatedAt)}`}
                suffix={
                  <>
                    <LibraryItemActions
                      view={library}
                      item={track}
                      noun={COPY.noun}
                      remove={deleteAudioTrack}
                      extras={[
                        {
                          label: COPY.refresh,
                          success: COPY.refreshDone,
                          run: () => syncAudioTrackScript(track.id),
                          disabled: !track.script || track.status === 'GENERATING',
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
        <section className={styles.audios} aria-labelledby="audio-library">
          <h2 id="audio-library" className={styles.sectionTitle}>
            {COPY.audios}
          </h2>
          {audios.length > 0 ? (
            <StudioAudioList audios={audios} />
          ) : (
            !assets.isLoading && <p className={styles.hint}>{COPY.noAudios}</p>
          )}
        </section>
        <BoxedList>
          <ProjectRows />
        </BoxedList>
      </div>
    </div>
  );
}
