'use client';

import React, { useState } from 'react';
import { HiOutlineEllipsisVertical } from 'react-icons/hi2';
import { useQueryClient } from '@tanstack/react-query';
import { MenuButton, type MenuItem } from '@/common/ui';
import { ConfirmDialog, NameDialog } from '@/modules/library/components/LibraryDialogs';
import { useLibraryNotify } from '@/modules/library/hooks/useLibrary';
import { deleteStudioProject, updateStudioProject, type StudioProject } from '../api/studio-projects.api';
import { studioProjectsQueryKey } from '../hooks/useStudioProjectsQuery';
import styles from '../styles/ClientHome.module.css';

const TITLE_MAX = 120;

type Dialog = 'rename' | 'remove' | null;

/** The «⋮» menu of one project card on Inicio: rename, archive or restore, and delete. */
export function ProjectCardActions({ project }: { project: StudioProject }) {
  const notify = useLibraryNotify();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const archived = project.status === 'ARCHIVED';
  const close = () => setDialog(null);

  const run = async (task: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await task();
      await queryClient.invalidateQueries({ queryKey: studioProjectsQueryKey });
      notify(message, 'success');
      close();
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const items: MenuItem[] = [
    ...(archived
      ? []
      : [{ label: 'Renombrar', onSelect: () => setDialog('rename'), disabled: busy }]),
    archived
      ? {
          label: 'Restaurar',
          disabled: busy,
          onSelect: () =>
            void run(() => updateStudioProject(project.id, { status: 'ACTIVE' }), `«${project.title}» volvió a tus proyectos.`),
        }
      : {
          label: 'Archivar',
          disabled: busy,
          onSelect: () =>
            void run(
              () => updateStudioProject(project.id, { status: 'ARCHIVED' }),
              `Se archivó «${project.title}». Lo encuentras en Archivados.`,
            ),
        },
    { label: 'Eliminar', danger: true, onSelect: () => setDialog('remove'), disabled: busy },
  ];

  return (
    <span className={styles.cardActions}>
      <MenuButton
        label={`Más acciones: ${project.title}`}
        icon={<HiOutlineEllipsisVertical aria-hidden="true" />}
        triggerClassName={styles.menuTrigger}
        items={items}
      />
      <NameDialog
        open={dialog === 'rename'}
        title="Renombrar proyecto"
        label="Nombre"
        initial={project.title}
        confirm="Guardar"
        maxLength={TITLE_MAX}
        busy={busy}
        onClose={close}
        onSave={(title) => void run(() => updateStudioProject(project.id, { title }), 'Nombre actualizado.')}
      />
      <ConfirmDialog
        open={dialog === 'remove'}
        title="Eliminar proyecto"
        description={`«${project.title}» se eliminará con sus etapas y la conversación con el agente. La investigación, el guion, la pista, las escenas y los videos que ya estén en sus talleres se conservan. Esta acción no se puede deshacer.`}
        confirm="Eliminar"
        busy={busy}
        onClose={close}
        onConfirm={() => void run(() => deleteStudioProject(project.id), `Se eliminó «${project.title}».`)}
      />
    </span>
  );
}
