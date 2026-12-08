'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { HiOutlineArchiveBox, HiOutlineFilm, HiOutlineQueueList } from 'react-icons/hi2';
import {
  ActionRow,
  BoxedList,
  Button,
  Chip,
  ChipGroup,
  ExpanderRow,
  Progress,
  Skeleton,
  StatusBadge,
  StatusPage,
} from '@/common/ui';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { renderArtifactUrl, type RenderJob } from '@/modules/studio/api/render-jobs.api';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { deleteVideo, type VideoStatus, type VideoSummary } from '../api/videos.api';
import { useImportProjectVideo, useLooseRenders, useVideoList, videoKeys } from '../hooks/useVideo';
import {
  VIDEO_STATUS_BADGE,
  VIDEO_STATUS_LABEL,
  formatLabel,
  videoHref,
  videoSubtitle,
} from '../lib/videoLabels';
import styles from '../styles/VideoList.module.css';
import { RenderJobCard, frameShapeOf, type FrameShape } from './RenderJobCard';
import { VideoStartForm } from './VideoStartForm';

const COPY = {
  title: 'Videos',
  mine: 'Tus videos',
  statusFilter: 'Filtrar por estado',
  formatFilter: 'Filtrar por formato',
  allStatus: 'Todos',
  allFormats: 'Todos los formatos',
  noMatch: 'Ningún video coincide con los filtros.',
  emptyTitle: 'Todavía no hay videos',
  emptyDescription:
    'Crea uno desde un proyecto o desde un guion y su pista: el taller lo monta, lo renderiza en cada formato, le pone portada, marca y subtítulos, y prepara la publicación.',
  loadError: 'No se pudieron cargar tus videos.',
  legacy: 'En tus proyectos',
  legacyHint: 'Proyectos del estudio que aún no tienen video en el taller; al traerlos se suman sus renders',
  importAction: 'Traer al taller',
  noLegacy: 'Todos tus proyectos ya tienen su video en el taller.',
  loose: 'Renders sueltos',
  looseHint: 'Renders hechos fuera del taller que no pertenecen a ningún video',
  noLoose: 'No hay renders sueltos.',
  more: 'Cargar más',
  emptyPlace: 'No hay videos en esta carpeta.',
  noun: 'video',
};

type StatusFilter = 'all' | VideoStatus;
type FormatFilter = 'all' | FrameShape;

const STATUS_FILTERS: StatusFilter[] = ['all', 'draft', 'rendering', 'ready', 'failed'];
const FORMAT_FILTERS: Record<FormatFilter, string> = {
  all: COPY.allFormats,
  vertical: 'Vertical',
  horizontal: 'Horizontal',
  square: 'Cuadrado',
};

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(iso));

function VideoCard({ video, actions }: { video: VideoSummary; actions: React.ReactNode }) {
  const cover = video.latestReady.find((render) => render.hasThumbnail);
  const progress = video.inProgress[0];
  const shape = frameShapeOf(cover?.templateId ?? video.formats[0] ?? 'explainer-horizontal');
  return (
    <li className={styles.card}>
      <span className={styles.thumb} data-format={shape}>
        {cover ? <img alt="" src={renderArtifactUrl(cover.id, 'THUMBNAIL')} loading="lazy" /> : <HiOutlineFilm aria-hidden />}
      </span>
      <div className={styles.cardHead}>
        <Link className={styles.cardLink} href={videoHref(video.id)}>
          {video.title}
        </Link>
        <StatusBadge status={VIDEO_STATUS_BADGE[video.status]} label={VIDEO_STATUS_LABEL[video.status]} />
        <span className={styles.cardActions}>{actions}</span>
      </div>
      <p className={styles.meta}>
        {videoSubtitle(video)} · {formatDate(video.updatedAt)}
      </p>
      {progress && <Progress value={progress.progress} label={formatLabel(progress.templateId)} />}
    </li>
  );
}

function ProjectRows({ videos }: { videos: VideoSummary[] }) {
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const importVideo = useImportProjectVideo();
  const linked = useMemo(() => new Set(videos.map((video) => video.project?.id).filter(Boolean)), [videos]);
  const projects = useQuery({
    queryKey: ['studio-projects', 'all'],
    queryFn: listStudioProjects,
    enabled: expanded,
    staleTime: 60_000,
  });
  const pending = (projects.data ?? [])
    .filter((project) => !linked.has(project.id))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  return (
    <ExpanderRow
      title={COPY.legacy}
      subtitle={COPY.legacyHint}
      prefix={<HiOutlineArchiveBox size={20} />}
      onFirstExpand={() => setExpanded(true)}
    >
      {projects.isLoading && <ActionRow title={<Skeleton width="12rem" />} />}
      {projects.isSuccess && pending.length === 0 && <ActionRow title={COPY.noLegacy} />}
      {pending.map((project) => (
        <ActionRow
          key={project.id}
          title={project.title}
          subtitle={formatDate(project.updatedAt)}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              loading={importVideo.isPending && importVideo.variables === project.id}
              onClick={() => importVideo.mutate(project.id, { onSuccess: (video) => router.push(videoHref(video.id)) })}
            >
              {COPY.importAction}
            </Button>
          }
        />
      ))}
    </ExpanderRow>
  );
}

function LooseRenders() {
  const [expanded, setExpanded] = useState(false);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [pages, setPages] = useState<Record<string, RenderJob[]>>({});
  const lastCursor = cursors[cursors.length - 1];
  const page = useLooseRenders(lastCursor, expanded);

  useEffect(() => {
    if (page.data) setPages((previous) => ({ ...previous, [lastCursor ?? '']: page.data.jobs }));
  }, [page.data, lastCursor]);

  const jobs = cursors.flatMap((cursor) => pages[cursor ?? ''] ?? []);
  const nextCursor = page.data?.nextCursor ?? null;
  return (
    <ExpanderRow
      title={COPY.loose}
      subtitle={COPY.looseHint}
      prefix={<HiOutlineQueueList size={20} />}
      onFirstExpand={() => setExpanded(true)}
    >
      {page.isLoading && <ActionRow title={<Skeleton width="12rem" />} />}
      {page.isSuccess && jobs.length === 0 && <ActionRow title={COPY.noLoose} />}
      {jobs.length > 0 && (
        <div className={styles.looseBox}>
          <ul className={styles.grid}>
            {jobs.map((job) => (
              <RenderJobCard key={job.id} job={job} />
            ))}
          </ul>
          {nextCursor !== null && (
            <Button
              variant="secondary"
              className={styles.more}
              loading={page.isFetching}
              onClick={() => setCursors((previous) => [...previous, nextCursor])}
            >
              {COPY.more}
            </Button>
          )}
        </div>
      )}
    </ExpanderRow>
  );
}

/** `/app/studio/videos`: start a video, the user's videos with filters, projects to bring in and loose renders. */
export function VideoListPage() {
  const list = useVideoList();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const items = list.data ?? [];
  const library = useLibraryView('videos', items, [...videoKeys.all, 'list']);
  const visible = library.visible.filter(
    (video) =>
      (statusFilter === 'all' || video.status === statusFilter) &&
      (formatFilter === 'all' || video.formats.some((format) => frameShapeOf(format) === formatFilter)),
  );

  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={list.isFetching && !list.isLoading} />
      <div className={styles.clamp}>
        <VideoStartForm />

        {list.isError && (
          <p role="alert" className={styles.error}>
            {COPY.loadError}
          </p>
        )}
        {list.isLoading && <Skeleton variant="block" height="14rem" />}
        {list.isSuccess && items.length === 0 && (
          <StatusPage compact icon={<HiOutlineFilm />} title={COPY.emptyTitle} description={COPY.emptyDescription} />
        )}
        {items.length > 0 && (
          <section className={styles.section} aria-labelledby="video-mine">
            <h2 id="video-mine" className={styles.sectionTitle}>
              {COPY.mine}
            </h2>
            <LibraryFolderBar view={library} />
            <div className={styles.filters}>
              <ChipGroup label={COPY.statusFilter}>
                {STATUS_FILTERS.map((id) => (
                  <Chip key={id} selected={statusFilter === id} onClick={() => setStatusFilter(id)}>
                    {id === 'all' ? COPY.allStatus : VIDEO_STATUS_LABEL[id]}
                  </Chip>
                ))}
              </ChipGroup>
              <ChipGroup label={COPY.formatFilter}>
                {(Object.keys(FORMAT_FILTERS) as FormatFilter[]).map((id) => (
                  <Chip key={id} selected={formatFilter === id} onClick={() => setFormatFilter(id)}>
                    {FORMAT_FILTERS[id]}
                  </Chip>
                ))}
              </ChipGroup>
            </div>
            <ul className={styles.grid}>
              {visible.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  actions={<LibraryItemActions view={library} item={video} noun={COPY.noun} remove={deleteVideo} />}
                />
              ))}
            </ul>
            <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
            {library.visible.length > 0 && visible.length === 0 && <p className={styles.hint}>{COPY.noMatch}</p>}
          </section>
        )}

        <BoxedList>
          <ProjectRows videos={items} />
          <LooseRenders />
        </BoxedList>
      </div>
    </div>
  );
}