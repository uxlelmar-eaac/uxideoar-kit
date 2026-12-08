'use client';

import { Button, IconButton, Input } from '@/common/ui';
import { useState } from 'react';
import {
  HiOutlineCheck,
  HiOutlineDocumentDuplicate,
  HiOutlineFolder,
  HiOutlineFolderPlus,
  HiOutlineInboxStack,
  HiOutlinePencil,
  HiOutlineSparkles,
  HiOutlineSquares2X2,
  HiOutlineStar,
  HiOutlineTrash,
  HiOutlineXMark,
} from 'react-icons/hi2';
import type { AssetFolder, LibraryAsset } from '../api/assets.api';
import { useAssetFolderMutations } from '../hooks/useAssets';
import { inPlace, ORIGIN_LABEL, ORIGIN_ORDER, type LibraryPlace } from '../lib/libraryView';
import styles from '../styles/LibrarySidebar.module.css';

/** Drag payload: the ids of the files being dragged. */
export const DRAG_TYPE = 'application/x-uxideoar-assets';

const SMART: { place: LibraryPlace; label: string; icon: React.ReactNode }[] = [
  { place: { type: 'all' }, label: 'Todo', icon: <HiOutlineSquares2X2 /> },
  { place: { type: 'favorites' }, label: 'Favoritos', icon: <HiOutlineStar /> },
  { place: { type: 'unfiled' }, label: 'Sin carpeta', icon: <HiOutlineInboxStack /> },
  { place: { type: 'unused' }, label: 'Sin usar', icon: <HiOutlineSparkles /> },
  { place: { type: 'duplicates' }, label: 'Repetidos', icon: <HiOutlineDocumentDuplicate /> },
];

const samePlace = (a: LibraryPlace, b: LibraryPlace): boolean => JSON.stringify(a) === JSON.stringify(b);

interface Props {
  assets: readonly LibraryAsset[];
  folders: readonly AssetFolder[];
  place: LibraryPlace;
  onPlace: (place: LibraryPlace) => void;
  /** Files dropped on a folder (or on «Sin carpeta» with `null`). */
  onDropFiles: (ids: number[], folderId: string | null) => void;
  onMessage: (message: string) => void;
}

/** Smart views, the automatic grouping by origin and the user's folders. */
export default function LibrarySidebar({ assets, folders, place, onPlace, onDropFiles, onMessage }: Props) {
  const { create, rename, remove } = useAssetFolderMutations();
  const [newName, setNewName] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const count = (target: LibraryPlace) => assets.filter(asset => inPlace(asset, target)).length;
  const origins = ORIGIN_ORDER.filter(origin => assets.some(asset => asset.origin === origin));

  const dropProps = (key: string, folderId: string | null) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      setDropTarget(key);
    },
    onDragLeave: () => setDropTarget(current => (current === key ? null : current)),
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setDropTarget(null);
      const ids = JSON.parse(event.dataTransfer.getData(DRAG_TYPE) || '[]') as number[];
      if (ids.length > 0) onDropFiles(ids, folderId);
    },
    'data-drop': dropTarget === key || undefined,
  });

  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      onMessage(done);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : 'No se pudo guardar la carpeta.');
    }
  };

  const item = (target: LibraryPlace, label: string, icon: React.ReactNode, extra: object = {}) => (
    <Button
      variant="ghost"
      size="sm"
      fullWidth
      className={styles.item}
      aria-current={samePlace(place, target) || undefined}
      onClick={() => onPlace(target)}
      {...extra}
    >
      <span className={styles.icon} aria-hidden>
        {icon}
      </span>
      <span className={styles.label}>{label}</span>
      <span className={styles.count}>{count(target)}</span>
    </Button>
  );

  return (
    <nav className={styles.sidebar} aria-label="Organizar biblioteca">
      <div className={styles.group}>
        {SMART.map(({ place: target, label, icon }) => (
          <div key={label}>
            {item(target, label, icon, target.type === 'unfiled' ? dropProps('unfiled', null) : {})}
          </div>
        ))}
      </div>

      {origins.length > 0 && (
        <div className={styles.group}>
          <p className={styles.heading}>Organizado solo</p>
          {origins.map(origin => (
            <div key={origin}>{item({ type: 'origin', origin }, ORIGIN_LABEL[origin] ?? origin, <HiOutlineSparkles />)}</div>
          ))}
        </div>
      )}

      <div className={styles.group}>
        <div className={styles.headingRow}>
          <p className={styles.heading}>Tus carpetas</p>
          <IconButton
            aria-label="Nueva carpeta"
            icon={<HiOutlineFolderPlus />}
            size="sm"
            variant="ghost"
            onClick={() => setNewName('')}
          />
        </div>
        {newName !== null && (
          <form
            className={styles.inline}
            onSubmit={event => {
              event.preventDefault();
              if (newName.trim()) void run(() => create.mutateAsync(newName.trim()), 'Carpeta creada.').then(() => setNewName(null));
            }}
          >
            <Input
              label="Nombre de la carpeta"
              hideLabel
              className={styles.input}
              maxLength={60}
              placeholder="Nombre"
              value={newName}
              autoFocus
              onChange={event => setNewName(event.target.value)}
              onKeyDown={event => event.key === 'Escape' && setNewName(null)}
            />
            <IconButton aria-label="Crear carpeta" icon={<HiOutlineCheck />} size="sm" type="submit" />
          </form>
        )}
        {folders.length === 0 && newName === null && (
          <p className={styles.empty}>Crea carpetas y arrastra archivos a ellas.</p>
        )}
        {folders.map(folder =>
          editing?.id === folder.id ? (
            <form
              key={folder.id}
              className={styles.inline}
              onSubmit={event => {
                event.preventDefault();
                void run(() => rename.mutateAsync({ id: folder.id, name: editing.name.trim() }), 'Carpeta renombrada.').then(() =>
                  setEditing(null),
                );
              }}
            >
              <Input
                label="Nuevo nombre"
                hideLabel
                className={styles.input}
                maxLength={60}
                value={editing.name}
                autoFocus
                onChange={event => setEditing({ id: folder.id, name: event.target.value })}
                onKeyDown={event => event.key === 'Escape' && setEditing(null)}
              />
              <IconButton aria-label="Guardar nombre" icon={<HiOutlineCheck />} size="sm" type="submit" />
              <IconButton aria-label="Cancelar" icon={<HiOutlineXMark />} size="sm" variant="ghost" onClick={() => setEditing(null)} />
            </form>
          ) : (
            <div key={folder.id} className={styles.folderRow}>
              {item({ type: 'folder', folderId: folder.id }, folder.name, <HiOutlineFolder />, dropProps(folder.id, folder.id))}
              <span className={styles.folderActions}>
                <IconButton
                  aria-label={`Renombrar ${folder.name}`}
                  icon={<HiOutlinePencil />}
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing({ id: folder.id, name: folder.name })}
                />
                <IconButton
                  aria-label={`Borrar carpeta ${folder.name}`}
                  icon={<HiOutlineTrash />}
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    if (!window.confirm(`¿Borrar la carpeta «${folder.name}»? Sus archivos quedan en la biblioteca.`)) return;
                    if (place.type === 'folder' && place.folderId === folder.id) onPlace({ type: 'all' });
                    void run(() => remove.mutateAsync(folder.id), 'Carpeta borrada; sus archivos siguen en la biblioteca.');
                  }}
                />
              </span>
            </div>
          ),
        )}
      </div>
    </nav>
  );
}
