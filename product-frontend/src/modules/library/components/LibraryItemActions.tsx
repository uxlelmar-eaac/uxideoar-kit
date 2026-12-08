'use client';

import React, { useState } from 'react';
import { HiOutlineEllipsisVertical } from 'react-icons/hi2';
import { useQueryClient } from '@tanstack/react-query';
import { MenuButton, type MenuItem } from '@/common/ui';
import { libraryKeys, type LibraryView, useLibraryNotify } from '../hooks/useLibrary';
import styles from '../styles/Library.module.css';
import { ConfirmDialog, FolderPickerDialog, NameDialog } from './LibraryDialogs';

export const ITEM_TITLE_MAX = 120;

/** A section-specific action such as «Actualizar» or «Mejorar con IA». */
export interface LibraryExtraAction {
  label: string;
  /** Shown once the action finishes. */
  success: string;
  /** Optional notice when a slow action starts. */
  started?: string;
  run: () => Promise<unknown>;
  disabled?: boolean;
}

export interface LibraryItemActionsProps {
  view: LibraryView;
  item: { id: string; title: string };
  /** Singular noun for messages, e.g. «investigación». */
  noun: string;
  remove: (id: string) => Promise<unknown>;
  extras?: readonly LibraryExtraAction[];
  /** Hides «Duplicar» where a copy makes no sense. */
  canDuplicate?: boolean;
}

type Dialog = 'rename' | 'move' | 'remove' | null;

/** The «⋮» menu of one library row: rename, duplicate, move to a folder, section extras and delete. */
export function LibraryItemActions({ view, item, noun, remove, extras = [], canDuplicate = true }: LibraryItemActionsProps) {
  const notify = useLibraryNotify();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setDialog(null);
  const fail = (error: unknown) => notify(error instanceof Error ? error.message : String(error), 'error');
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: view.listKey }),
      queryClient.invalidateQueries({ queryKey: libraryKeys.folders(view.section) }),
    ]);

  const runBusy = async (task: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await task();
      await refresh();
      notify(message, 'success');
      close();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const items: MenuItem[] = [
    { label: 'Renombrar', onSelect: () => setDialog('rename'), disabled: busy },
    ...(canDuplicate
      ? [
          {
            label: 'Duplicar',
            disabled: busy || view.duplicateItem.isPending,
            onSelect: () =>
              view.duplicateItem.mutate(item.id, {
                onSuccess: () => notify(`Se creó una copia de «${item.title}».`, 'success'),
                onError: fail,
              }),
          },
        ]
      : []),
    ...(view.available ? [{ label: 'Mover a carpeta', onSelect: () => setDialog('move'), disabled: busy }] : []),
    ...extras.map((extra) => ({
      label: extra.label,
      disabled: busy || extra.disabled,
      onSelect: () => {
        if (extra.started) notify(extra.started, 'alert');
        void runBusy(extra.run, extra.success);
      },
    })),
    { label: 'Eliminar', danger: true, onSelect: () => setDialog('remove'), disabled: busy },
  ];

  return (
    <span className={styles.suffix}>
      <MenuButton
        label={`Más acciones: ${item.title}`}
        icon={<HiOutlineEllipsisVertical aria-hidden="true" />}
        triggerClassName={styles.menuTrigger}
        items={items}
      />
      <NameDialog
        open={dialog === 'rename'}
        title={`Renombrar ${noun}`}
        label="Nombre"
        initial={item.title}
        confirm="Guardar"
        maxLength={ITEM_TITLE_MAX}
        busy={view.updateItem.isPending}
        onClose={close}
        onSave={(title) =>
          view.updateItem.mutate(
            { id: item.id, changes: { title } },
            {
              onSuccess: () => {
                notify('Nombre actualizado.', 'success');
                close();
              },
              onError: fail,
            },
          )
        }
      />
      <FolderPickerDialog
        open={dialog === 'move'}
        title={`Mover «${item.title}»`}
        noneLabel="Sin carpeta"
        tree={view.tree}
        current={view.placements[item.id] ?? null}
        busy={view.updateItem.isPending}
        onClose={close}
        onPick={(folderId) =>
          view.updateItem.mutate(
            { id: item.id, changes: { folderId } },
            {
              onSuccess: () => {
                notify(folderId ? 'Movido a la carpeta.' : 'Quitado de la carpeta.', 'success');
                close();
              },
              onError: fail,
            },
          )
        }
      />
      <ConfirmDialog
        open={dialog === 'remove'}
        title={`Eliminar ${noun}`}
        description={`«${item.title}» se eliminará definitivamente. Esta acción no se puede deshacer.`}
        confirm="Eliminar"
        busy={busy}
        onClose={close}
        onConfirm={() => void runBusy(() => remove(item.id), `Se eliminó «${item.title}».`)}
      />
    </span>
  );
}
