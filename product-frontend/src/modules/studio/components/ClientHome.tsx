'use client';

import Link from 'next/link';
import { useState } from 'react';
import { HiArrowRight, HiOutlineArchiveBox, HiOutlineFilm, HiPlus } from 'react-icons/hi2';
import { Badge, Button, Card, Chip, ChipGroup, EmptyState, PageHeader, Skeleton } from '@/common/ui';
import type { StudioProject } from '../api/studio-projects.api';
import { useArchivedStudioProjectsQuery, useStudioProjectsQuery } from '../hooks/useStudioProjectsQuery';
import { ProjectCardActions } from './ProjectCardActions';
import styles from '../styles/ClientHome.module.css';

const PROJECT_STATUS: Record<string, { label: string; tone: 'info' | 'success' | 'neutral' }> = {
  ACTIVE: { label: 'En curso', tone: 'info' },
  COMPLETED: { label: 'Completado', tone: 'success' },
  ARCHIVED: { label: 'Archivado', tone: 'neutral' },
};

const COPY = {
  eyebrow: 'Mi estudio',
  title: 'Mis proyectos',
  subtitle: 'Cada proyecto guarda el guion, las etapas y el hilo del agente.',
  createVideo: 'Nuevo video',
  resume: 'Continuar donde quedaste',
  resumeAction: 'Continuar',
  recent: 'Todos los proyectos',
  rendersCatalog: 'Mis videos',
  loadError: 'No se pudo leer tus proyectos:',
  emptyTitle: 'Todavía no hay proyectos',
  emptyDescription: 'Escribe el primero en el estudio y aparecerá aquí.',
  openProject: 'Abrir',
  updated: 'Actualizado',
  viewLabel: 'Qué proyectos ver',
  viewActive: 'Proyectos',
  viewArchived: 'Archivados',
  archivedTitle: 'Proyectos archivados',
  archivedEmptyTitle: 'No hay proyectos archivados',
  archivedEmptyDescription: 'Archiva un proyecto desde su menú ⋮ para sacarlo de la lista sin borrarlo.',
};

type View = 'active' | 'archived';

const SKELETON_CARDS = 6;

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const projectHref = (project: StudioProject) => `/app/studio/${encodeURIComponent(project.id)}`;

function ProjectStatus({ status }: { status: string }) {
  const known = PROJECT_STATUS[status];
  return <Badge tone={known?.tone ?? 'neutral'}>{known?.label ?? status}</Badge>;
}

/** Placeholder cover from the title initial until the list API carries the cover job. */
function ProjectCover({ title }: { title: string }) {
  return (
    <span className={styles.cover} aria-hidden="true">
      <span className={styles.coverInitial}>{title.trim().charAt(0).toUpperCase() || '?'}</span>
    </span>
  );
}

/** Client landing: continue the latest project, browse the rest or start a new video. */
export default function ClientHome() {
  const [view, setView] = useState<View>('active');
  const activeQuery = useStudioProjectsQuery();
  const archivedQuery = useArchivedStudioProjectsQuery(view === 'archived');
  const projectsQuery = view === 'archived' ? archivedQuery : activeQuery;
  const projects = [...(projectsQuery.data ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const latest = (activeQuery.data ?? [])
    .filter(project => project.status === 'ACTIVE')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const loading = projectsQuery.isLoading;
  const archivedView = view === 'archived';

  return (
    <section className={styles.container}>
      <PageHeader
        eyebrow={COPY.eyebrow}
        title={COPY.title}
        subtitle={COPY.subtitle}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link href="/app/studio/videos">{COPY.rendersCatalog}</Link>
            </Button>
            <Button asChild variant="accent" iconStart={<HiPlus aria-hidden />}>
              <Link href="/app/studio">{COPY.createVideo}</Link>
            </Button>
          </>
        }
      />

      {projectsQuery.isError && (
        <p className={styles.alert} role="alert">
          {COPY.loadError} {projectsQuery.error.message}
        </p>
      )}

      {latest && !archivedView && (
        <section aria-labelledby="home-resume">
          <h2 id="home-resume" className={styles.sectionTitle}>{COPY.resume}</h2>
          <Card variant="raised" className={styles.resume}>
            <ProjectCover title={latest.title} />
            <div className={styles.resumeText}>
              <span className={styles.cardTitle}>{latest.title}</span>
              <span className={styles.date}>{COPY.updated} {formatDate(latest.updatedAt)}</span>
            </div>
            <Button asChild variant="primary" iconEnd={<HiArrowRight aria-hidden />}>
              <Link href={projectHref(latest)}>{COPY.resumeAction}</Link>
            </Button>
          </Card>
        </section>
      )}

      <ChipGroup label={COPY.viewLabel}>
        <Chip selected={!archivedView} onClick={() => setView('active')}>{COPY.viewActive}</Chip>
        <Chip selected={archivedView} onClick={() => setView('archived')}>{COPY.viewArchived}</Chip>
      </ChipGroup>

      {!loading && projects.length === 0 && !projectsQuery.isError && archivedView ? (
        <EmptyState icon={<HiOutlineArchiveBox />} title={COPY.archivedEmptyTitle} description={COPY.archivedEmptyDescription} />
      ) : !loading && projects.length === 0 && !projectsQuery.isError ? (
        <EmptyState
          icon={<HiOutlineFilm />}
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          action={
            <Button asChild variant="accent" iconStart={<HiPlus aria-hidden />}>
              <Link href="/app/studio">{COPY.createVideo}</Link>
            </Button>
          }
        />
      ) : (
        <section aria-labelledby="home-projects">
          <h2 id="home-projects" className={styles.sectionTitle}>{archivedView ? COPY.archivedTitle : COPY.recent}</h2>
          <ul className={styles.list} aria-busy={loading}>
            {loading
              ? Array.from({ length: SKELETON_CARDS }, (_, index) => (
                  <li key={index}>
                    <Skeleton variant="block" height="12rem" />
                  </li>
                ))
              : projects.map(project => (
                  <li key={project.id} className={styles.item}>
                    <Link className={styles.card} href={projectHref(project)} aria-label={`${COPY.openProject} ${project.title}`}>
                      <ProjectCover title={project.title} />
                      <span className={styles.cardBody}>
                        <span className={styles.cardTitle}>{project.title}</span>
                        <span className={styles.cardMeta}>
                          <ProjectStatus status={project.status} />
                          <span className={styles.date}>{formatDate(project.updatedAt)}</span>
                        </span>
                      </span>
                    </Link>
                    <ProjectCardActions project={project} />
                  </li>
                ))}
          </ul>
        </section>
      )}
    </section>
  );
}
