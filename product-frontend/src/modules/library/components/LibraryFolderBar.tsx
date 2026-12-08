'use client';

import React, { useState } from 'react';
import { HiOutlineEllipsisHorizontal, HiOutlineFolderPlus } from 'react-icons/hi2';
import { Button, Chip, ChipGroup, MenuButton } from '@/common/ui';
import { type LibraryView, useLibraryNotify } from '../hooks/useLibrary';
import { descendantIds } from '../lib/libraryPlaces';
import styles from '../styles/Library.module.css';
import { ConfirmDialog, FolderPickerDialog, NameDialog } from './LibraryDialogs';

export const FOLDER_NAME_MAX = 60;

const COPY = {
  group: 'Carpetas',
  all: 'Todas',
  unfiled: 'Sin carpeta',
  newFolder: 'Nueva carpeta',
  newSubfolder: 'Nueva subcarpeta',
  folderName: 'Nombre de la carpeta',
  create: 'Crear',
  options: 'Opciones de carpeta',
  rename: 'Renombrar carpeta',
  save: 'Guardar',
  move: 'Mover carpeta',
  top: 'Nivel principal',
  remove: 'Borrar carpeta',
  removeHint: 'Sus elementos y subcarpetas no se borran: pasan a la carpeta de arriba.',
  pending: 'Las carpetas se activan cuando se aplique la actualización de la base de datos (migración library_folders).',
  created: 'Carpeta creada.',
  saved: 'Carpeta actualizada.',
  removed: 'Carpeta borrada.',
};

type Dialog = 'create' | 'rename' | 'move' | 'remove' | null;

/** Folder filter (Todas · Sin carpeta · folders) and the folder tools of a studio list. */
export function LibraryFolderBar({ view }: { view: LibraryView }) {
  const notify = useLibraryNotify();
  const [dialog, setDialog] = useState<Dialog>(null);
  if (view.pending) return <p className={styles.note}>{COPY.pending}</p>;
  if (!view.available) return null;

  const { place } = view;
  const selected = place.kind === 'folder' ? view.folders.find((f) => f.id === place.id) : undefined;
  const close = () => setDialog(null);
  const fail = (error: Error) => notify(error.message, 'error');
  const done = (message: string) => () => {
    notify(message, 'success');
    close();
  };

  return (
    <div className={styles.bar}>
      <ChipGroup label={COPY.group} className={styles.chips}>
        <Chip selected={view.place.kind === 'all'} onClick={() => view.setPlace({ kind: 'all' })}>
          {COPY.all}
          <span className={styles.count}>{view.total}</span>
        </Chip>
        <Chip selected={view.place.kind === 'unfiled'} onClick={() => view.setPlace({ kind: 'unfiled' })}>
          {COPY.unfiled}
          <span className={styles.count}>{view.counts.unfiled}</span>
        </Chip>
        {view.tree.map(({ folder, depth }) => (
          <Chip
            key={folder.id}
            className={depth > 0 ? styles.nested : undefined}
            selected={selected?.id === folder.id}
            onClick={() => view.setPlace({ kind: 'folder', id: folder.id })}
          >
            {depth > 0 && <span aria-hidden="true">{`${'↳'.repeat(depth)} `}</span>}
            {folder.name}
            <span className={styles.count}>{view.counts.byFolder[folder.id] ?? 0}</span>
          </Chip>
        ))}
      </ChipGroup>
      <div className={styles.tools}>
        <Button size="sm" variant="ghost" iconStart={<HiOutlineFolderPlus aria-hidden="true" />} onClick={() => setDialog('create')}>
          {selected ? COPY.newSubfolder : COPY.newFolder}
        </Button>
        {selected && (
          <MenuButton
            label={`${COPY.options}: ${selected.name}`}
            icon={<HiOutlineEllipsisHorizontal />}
            triggerClassName={styles.menuTrigger}
            items={[
              { label: COPY.rename, onSelect: () => setDialog('rename') },
              { label: COPY.move, onSelect: () => setDialog('move') },
              { label: COPY.remove, onSelect: () => setDialog('remove'), danger: true },
            ]}
          />
        )}
      </div>

      <NameDialog
        open={dialog === 'create'}
        title={selected ? `${COPY.newSubfolder} en «${selected.name}»` : COPY.newFolder}
        label={COPY.folderName}
        confirm={COPY.create}
        maxLength={FOLDER_NAME_MAX}
        busy={view.createFolder.isPending}
        onClose={close}
        onSave={(name) =>
          view.createFolder.mutate(
            { name, parentId: selected?.id ?? null },
            {
              onSuccess: (folder) => {
                done(COPY.created)();
                view.setPlace({ kind: 'folder', id: folder.id });
              },
              onError: fail,
            },
          )
        }
      />
      {selected && (
        <>
          <NameDialog
            open={dialog === 'rename'}
            title={COPY.rename}
            label={COPY.folderName}
            initial={selected.name}
            confirm={COPY.save}
            maxLength={FOLDER_NAME_MAX}
            busy={view.updateFolder.isPending}
            onClose={close}
            onSave={(name) =>
              view.updateFolder.mutate({ id: selected.id, changes: { name } }, { onSuccess: done(COPY.saved), onError: fail })
            }
          />
          <FolderPickerDialog
            open={dialog === 'move'}
            title={`${COPY.move}: ${selected.name}`}
            noneLabel={COPY.top}
            tree={view.tree}
            current={selected.parentId}
            excluded={descendantIds(view.folders, selected.id)}
            busy={view.updateFolder.isPending}
            onClose={close}
            onPick={(parentId) =>
              view.updateFolder.mutate({ id: selected.id, changes: { parentId } }, { onSuccess: done(COPY.saved), onError: fail })
            }
          />
          <ConfirmDialog
            open={dialog === 'remove'}
            title={`${COPY.remove} «${selected.name}»`}
            description={COPY.removeHint}
            confirm={COPY.remove}
            busy={view.removeFolder.isPending}
            onClose={close}
            onConfirm={() =>
              view.removeFolder.mutate(selected.id, {
                onSuccess: () => {
                  done(COPY.removed)();
                  view.setPlace(selected.parentId ? { kind: 'folder', id: selected.parentId } : { kind: 'all' });
                },
                onError: fail,
              })
            }
          />
        </>
      )}
    </div>
  );
}

/** Shown when the section has items but none in the selected folder. */
export function LibraryEmptyPlace({ view, text }: { view: LibraryView; text: string }) {
  if (view.total === 0 || view.visible.length > 0) return null;
  return <p className={styles.note}>{text}</p>;
}
