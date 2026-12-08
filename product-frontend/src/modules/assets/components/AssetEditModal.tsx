'use client';

import { Button, Chip, ChipGroup, Input, Modal, Select } from '@/common/ui';
import { useEffect, useState } from 'react';
import type { AssetFolder, LibraryAsset } from '../api/assets.api';
import { useUpdateAssetMutation } from '../hooks/useAssets';
import { ORIGIN_LABEL, parseTags } from '../lib/libraryView';
import styles from '../styles/AssetLibrary.module.css';

interface Props {
  asset: LibraryAsset | null;
  folders: readonly AssetFolder[];
  onClose: () => void;
  onMessage: (message: string) => void;
}

const NO_FOLDER = '';

/** Rename, file into a folder and tag one file; shows where it is used and how it was made. */
export default function AssetEditModal({ asset, folders, onClose, onMessage }: Props) {
  const update = useUpdateAssetMutation();
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState(NO_FOLDER);
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!asset) return;
    setTitle(asset.customTitle ? asset.title : '');
    setFolderId(asset.folderId ?? NO_FOLDER);
    setTags(asset.tags.join(', '));
  }, [asset]);

  if (!asset) return null;

  const current = parseTags(tags);
  const suggestions = asset.autoTags.filter(tag => !current.includes(tag));

  const save = async () => {
    try {
      await update.mutateAsync({
        id: asset.id,
        patch: { title: title.trim() || null, folderId: folderId || null, tags: current },
      });
      onMessage('Archivo organizado.');
      onClose();
    } catch (error) {
      onMessage(error instanceof Error ? error.message : 'No se pudo guardar.');
    }
  };

  return (
    <Modal
      open
      title="Organizar archivo"
      description={`${ORIGIN_LABEL[asset.origin] ?? asset.origin} · ${asset.name}`}
      onClose={onClose}
      onSubmit={event => {
        event.preventDefault();
        void save();
      }}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={update.isPending}>
            Guardar
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <Input
          label="Nombre"
          hint="Déjalo vacío para usar el nombre automático."
          maxLength={120}
          value={title}
          placeholder={asset.customTitle ? '' : asset.title}
          onChange={event => setTitle(event.target.value)}
        />
        <Select
          label="Carpeta"
          value={folderId}
          options={[{ value: NO_FOLDER, label: 'Sin carpeta' }, ...folders.map(folder => ({ value: folder.id, label: folder.name }))]}
          onChange={event => setFolderId(event.target.value)}
        />
        <Input
          label="Etiquetas"
          hint="Separadas por comas, hasta 12."
          value={tags}
          onChange={event => setTags(event.target.value)}
        />
        {suggestions.length > 0 && (
          <ChipGroup label="Etiquetas sugeridas">
            {suggestions.map(tag => (
              <Chip key={tag} onClick={() => setTags([...current, tag].join(', '))}>
                + {tag}
              </Chip>
            ))}
          </ChipGroup>
        )}
        <div className={styles.facts}>
          <p className={styles.factsTitle}>{'Dónde se usa'}</p>
          {asset.usage.length === 0 ? (
            <p className={styles.hint}>{'En ningún guion gráfico, pista, video ni kit de marca.'}</p>
          ) : (
            <ul className={styles.factsList}>
              {asset.usage.map(use => (
                <li key={`${use.kind}-${use.id}-${use.detail}`}>
                  {use.title} · {use.detail}
                  {use.projectTitle && use.projectTitle !== use.title ? ` (proyecto ${use.projectTitle})` : ''}
                </li>
              ))}
            </ul>
          )}
          {asset.prompt && (
            <>
              <p className={styles.factsTitle}>{'Cómo se generó'}</p>
              <p className={styles.prompt}>{asset.prompt}</p>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
