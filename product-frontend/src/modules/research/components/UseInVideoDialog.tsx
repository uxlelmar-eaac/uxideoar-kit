'use client';

import Link from 'next/link';
import React from 'react';
import { HiCheck, HiOutlineFilm } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Modal, Skeleton, Spinner, StatusPage } from '@/common/ui';
import { useStudioProjectsQuery } from '@/modules/studio/hooks/useStudioProjectsQuery';
import type { ResearchDetail } from '../api/research.api';
import { useResearchActions } from '../hooks/useResearch';

const COPY = {
  title: 'Usar en un video',
  description: 'El video recibe el brief como su investigación; el guion parte del ángulo elegido.',
  projects: 'Tus videos',
  linked: 'Ya usa esta investigación',
  emptyTitle: 'Todavía no tienes videos',
  newVideo: 'Crear un video',
  close: 'Listo',
};

const NEW_VIDEO_HREF = '/app/studio/nuevo';
const projectHref = (id: string) => `/app/studio/${id}?etapa=idea`;

export interface UseInVideoDialogProps {
  research: ResearchDetail;
  open: boolean;
  onClose: () => void;
  onLinked: (projectTitle: string) => void;
  onError: (error: Error) => void;
}

/** Picks the studio project that should use this research (and its chosen angle). */
export function UseInVideoDialog({ research, open, onClose, onLinked, onError }: UseInVideoDialogProps) {
  const projects = useStudioProjectsQuery();
  const { link } = useResearchActions(research.id);
  const linkedIds = new Set(research.projects.map((project) => project.id));

  return (
    <Modal
      open={open}
      title={COPY.title}
      description={COPY.description}
      onClose={onClose}
      footer={
        <>
          <Button asChild variant="ghost">
            <Link href={NEW_VIDEO_HREF}>{COPY.newVideo}</Link>
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {COPY.close}
          </Button>
        </>
      }
    >
      {projects.isLoading && <Skeleton variant="block" height="8rem" />}
      {projects.isSuccess && projects.data.length === 0 && (
        <StatusPage compact icon={<HiOutlineFilm />} title={COPY.emptyTitle} />
      )}
      {projects.data && projects.data.length > 0 && (
        <BoxedList title={COPY.projects}>
          {projects.data.map((project) => {
            const linked = linkedIds.has(project.id);
            const linking = link.isPending && link.variables === project.id;
            return (
              <ActionRow
                key={project.id}
                title={project.title}
                subtitle={linked ? COPY.linked : undefined}
                prefix={<HiOutlineFilm size={20} />}
                href={linked ? projectHref(project.id) : undefined}
                linkAs={Link}
                onActivate={
                  linked
                    ? undefined
                    : () => link.mutate(project.id, { onSuccess: () => onLinked(project.title), onError })
                }
                suffix={linking ? <Spinner size="sm" /> : linked ? <HiCheck aria-hidden="true" /> : undefined}
              />
            );
          })}
        </BoxedList>
      )}
    </Modal>
  );
}
