'use client';

import Link from 'next/link';
import React from 'react';
import { HiCheck, HiOutlineFilm } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Modal, Skeleton, Spinner, StatusPage } from '@/common/ui';
import { useStudioProjectsQuery } from '@/modules/studio/hooks/useStudioProjectsQuery';
import type { ScriptDetail } from '../api/scripts.api';
import { useScriptActions } from '../hooks/useScript';

const COPY = {
  title: 'Usar en un video',
  description:
    'El video recibe este guion como su texto narrado (y la investigación de la que sale). Si después editas el guion, vuelve a usarlo para actualizar el video.',
  projects: 'Tus videos',
  linked: 'Ya usa este guion · tócalo para actualizarlo',
  emptyTitle: 'Todavía no tienes videos',
  newVideo: 'Crear un video',
  close: 'Listo',
};

const NEW_VIDEO_HREF = '/app/studio/nuevo';

export interface UseInScriptDialogProps {
  script: ScriptDetail;
  open: boolean;
  onClose: () => void;
  onLinked: (projectTitle: string) => void;
  onError: (error: Error) => void;
}

/** Picks the studio projects narrated by this script; linked ones can be refreshed with the latest text. */
export function UseInScriptDialog({ script, open, onClose, onLinked, onError }: UseInScriptDialogProps) {
  const projects = useStudioProjectsQuery();
  const { link } = useScriptActions(script.id);
  const linkedIds = new Set(script.projects.map((project) => project.id));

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
                onActivate={() =>
                  link.mutate(project.id, { onSuccess: () => onLinked(project.title), onError })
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
