'use client';

import { EmptyState, PageHeader, Skeleton } from '@/common/ui';
import { useMemo, useRef, useState } from 'react';
import { HiOutlineArrowUpTray, HiOutlinePhoto } from 'react-icons/hi2';
import type { BulkAssetRequest, LibraryAsset } from '../api/assets.api';
import {
  useAssetFoldersQuery,
  useAssetsQuery,
  useBulkAssetsMutation,
  useDeleteAssetMutation,
  useUpdateAssetMutation,
  useUploadAssetMutation,
} from '../hooks/useAssets';
import { filterAssets, groupAssets, sortAssets, topTags, type LibraryPlace } from '../lib/libraryView';
import styles from '../styles/AssetLibrary.module.css';
import AssetCard from './AssetCard';
import AssetEditModal from './AssetEditModal';
import LibraryBulkBar from './LibraryBulkBar';
import LibrarySidebar from './LibrarySidebar';
import LibraryToolbar, { type LibraryFilters } from './LibraryToolbar';

const ACCEPTED = 'image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm';
const MAX_MB = 6;
/** Short scene clips may weigh more; the server checks the real type. */
const MAX_CLIP_MB = 40;

const COPY = {
  eyebrow: 'Biblioteca',
  title: 'Tu material',
  subtitle:
    'Se ordena sola por origen y por dónde usas cada archivo; tú la organizas con carpetas, favoritos, etiquetas y nombres propios.',
  dropTitle: 'Arrastra aquí una imagen, una canción o un clip',
  dropHint: `o pulsa para elegir un archivo · imágenes y audio hasta ${MAX_MB} MB, clips hasta ${MAX_CLIP_MB} MB`,
  uploading: 'Subiendo…',
  tooBig: `Las imágenes y la música no pueden pasar de ${MAX_MB} MB, ni los clips de ${MAX_CLIP_MB} MB.`,
  moduleOff: 'El módulo «Biblioteca» está apagado para tu usuario. Pídele a root que lo active en Permisos.',
  loadError: 'No se pudo leer la biblioteca:',
  emptyTitle: 'Todavía no hay material',
  emptyDescription: 'Sube una imagen, una canción o un clip; lo que generes en el estudio también llega aquí.',
  noMatch: 'Nada coincide con esta vista. Prueba con otra carpeta, tipo o búsqueda.',
};

const BULK_DONE: Record<BulkAssetRequest['action'], string> = {
  move: 'Archivos movidos.',
  favorite: 'Marcados como favoritos.',
  unfavorite: 'Quitados de favoritos.',
  tag: 'Etiquetas añadidas.',
  untag: 'Etiquetas quitadas.',
  delete: 'Archivos borrados.',
};

/** The library: organised by itself (origin, use, repeats) and by the user (folders, favourites, tags). */
export default function AssetLibrary() {
  const assets = useAssetsQuery();
  const folders = useAssetFoldersQuery();
  const upload = useUploadAssetMutation();
  const remove = useDeleteAssetMutation();
  const update = useUpdateAssetMutation();
  const bulk = useBulkAssetsMutation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [place, setPlace] = useState<LibraryPlace>({ type: 'all' });
  const [filters, setFilters] = useState<LibraryFilters>({ query: '', kind: 'all', sort: 'newest', group: 'project', tag: null });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<LibraryAsset | null>(null);

  const isModuleOff = assets.error?.message.includes('Module') ?? false;
  const all = useMemo(() => assets.data ?? [], [assets.data]);
  const folderList = useMemo(() => folders.data ?? [], [folders.data]);
  const visible = useMemo(
    () => sortAssets(filterAssets(all, { place, kind: filters.kind, query: filters.query, tag: filters.tag }), filters.sort),
    [all, place, filters],
  );
  const sections = useMemo(() => groupAssets(visible, filters.group, folderList), [visible, filters.group, folderList]);
  const tags = useMemo(() => topTags(all), [all]);
  const selectedIds = [...selected].filter(id => all.some(asset => asset.id === id));
  const busy = bulk.isPending || remove.isPending || update.isPending;

  const runBulk = async (request: Omit<BulkAssetRequest, 'ids'>, ids = selectedIds) => {
    try {
      const { affected } = await bulk.mutateAsync({ ...request, ids });
      setMessage(`${BULK_DONE[request.action]} (${affected})`);
      if (request.action === 'delete') setSelected(new Set());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo aplicar la acción.');
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const limitMb = file.type.startsWith('video/') ? MAX_CLIP_MB : MAX_MB;
    if (file.size > limitMb * 1024 * 1024) {
      setMessage(COPY.tooBig);
      return;
    }
    try {
      const asset = await upload.mutateAsync(file);
      if (place.type === 'folder') await update.mutateAsync({ id: asset.id, patch: { folderId: place.folderId } });
      setMessage(`Subida: ${file.name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo subir el archivo.');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const toggle = (id: number) =>
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const card = (asset: LibraryAsset) => (
    <AssetCard
      key={asset.id}
      asset={asset}
      selected={selected.has(asset.id)}
      dragIds={() => (selected.has(asset.id) ? selectedIds : [asset.id])}
      busy={busy}
      onSelect={toggle}
      onFavorite={item =>
        update
          .mutateAsync({ id: item.id, patch: { favorite: !item.favorite } })
          .catch(error => setMessage(error instanceof Error ? error.message : 'No se pudo guardar.'))
      }
      onEdit={setEditing}
      onDelete={item => {
        if (!window.confirm(`¿Borrar «${item.title}»? No se puede deshacer.`)) return;
        remove
          .mutateAsync(item.id)
          .then(() => setMessage('Archivo borrado.'))
          .catch(error => setMessage(error instanceof Error ? error.message : 'No se pudo borrar el archivo.'));
      }}
      onTag={tag => setFilters(current => ({ ...current, tag }))}
    />
  );

  return (
    <section className={styles.container}>
      <PageHeader eyebrow={COPY.eyebrow} title={COPY.title} subtitle={COPY.subtitle} />

      {isModuleOff && <p className={styles.alert}>{COPY.moduleOff}</p>}
      {assets.isError && !isModuleOff && (
        <p className={styles.alert}>
          {COPY.loadError} {assets.error.message}
        </p>
      )}

      <label
        className={styles.dropzone}
        data-dragging={dragging || undefined}
        aria-disabled={upload.isPending || undefined}
        onDragOver={event => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (!upload.isPending) void handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        <input
          accept={ACCEPTED}
          className={styles.fileInput}
          disabled={upload.isPending}
          onChange={event => handleFile(event.target.files?.[0])}
          ref={inputRef}
          type="file"
        />
        <HiOutlineArrowUpTray className={styles.dropIcon} aria-hidden />
        <span className={styles.dropTitle}>{upload.isPending ? COPY.uploading : COPY.dropTitle}</span>
        <span className={styles.dropHint}>{COPY.dropHint}</span>
      </label>

      {message && (
        <p className={styles.note} role="status">
          {message}
        </p>
      )}

      {!assets.isLoading && all.length === 0 && !assets.isError ? (
        <EmptyState icon={<HiOutlinePhoto />} title={COPY.emptyTitle} description={COPY.emptyDescription} />
      ) : (
        <div className={styles.layout}>
          <LibrarySidebar
            assets={all}
            folders={folderList}
            place={place}
            onPlace={next => {
              setPlace(next);
              setSelected(new Set());
            }}
            onDropFiles={(ids, folderId) => void runBulk({ action: 'move', folderId }, ids)}
            onMessage={setMessage}
          />
          <div className={styles.main}>
            <LibraryToolbar filters={filters} tags={tags} onChange={patch => setFilters(current => ({ ...current, ...patch }))} />
            {selectedIds.length > 0 && (
              <LibraryBulkBar
                count={selectedIds.length}
                visibleCount={visible.length}
                folders={folderList}
                busy={busy}
                onAction={request => void runBulk(request)}
                onSelectAll={() => setSelected(new Set(visible.map(asset => asset.id)))}
                onClear={() => setSelected(new Set())}
              />
            )}
            {assets.isLoading ? (
              <ul className={styles.grid} aria-busy>
                {Array.from({ length: 6 }, (_, index) => (
                  <li key={index}>
                    <Skeleton variant="block" height="13rem" />
                  </li>
                ))}
              </ul>
            ) : visible.length === 0 ? (
              <p className={styles.hint}>{COPY.noMatch}</p>
            ) : (
              sections.map(section => (
                <section key={section.key} className={styles.section} aria-label={section.label || 'Archivos'}>
                  {section.label && (
                    <h2 className={styles.sectionTitle}>
                      {section.label} <span className={styles.sectionCount}>{section.items.length}</span>
                    </h2>
                  )}
                  <ul className={styles.grid}>{section.items.map(card)}</ul>
                </section>
              ))
            )}
          </div>
        </div>
      )}

      <AssetEditModal asset={editing} folders={folderList} onClose={() => setEditing(null)} onMessage={setMessage} />
    </section>
  );
}
