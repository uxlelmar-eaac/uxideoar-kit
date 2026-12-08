'use client';

import { useState } from 'react';
import { HiOutlineUserCircle } from 'react-icons/hi2';
import { Banner, Button, Skeleton } from '@/common/ui';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { assetContentUrl } from '@/modules/video/lib/videoLabels';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import { deletePresenter, type Presenter } from '../api/creative.api';
import { PRESENTERS_KEY, usePresenterActions, usePresenterCapabilities, usePresenters } from '../hooks/useCreative';
import PresenterForm from './PresenterForm';
import avatarStyles from '@/modules/avatars/styles/Avatars.module.css';
import styles from '../styles/Creative.module.css';

const COPY = {
  title: 'Presentadores',
  gpuOn: 'Cabeza parlante activa: el retrato del presentador habla en la primera y la última escena.',
  gpuOff:
    'El servidor GPU de cabezas parlantes no está conectado. Tus presentadores siguen funcionando: la voz narra y el retrato se muestra como imagen fija.',
  newTitle: 'Nuevo presentador',
  empty: 'Aún no tienes presentadores.',
  edit: 'Editar',
  close: 'Cerrar',
  emptyPlace: 'No hay presentadores en esta carpeta.',
  noun: 'presentador',
  cloned: 'Voz clonada',
  saved: 'Presentador guardado.',
  editTitle: (name: string) => `Editar a ${name}`,
};

const voiceLabel = (presenter: Presenter, labelOf: (id: string | null | undefined) => string) =>
  presenter.voiceProvider === 'elevenlabs' ? COPY.cloned : labelOf(presenter.voiceId);

/** `/app/presentadores`: create and edit the user's digital presenters, in the same grid as Avatares (AV-6.3). */
export default function PresentersPage() {
  const voices = useNarrationVoices();
  const presenters = usePresenters();
  const capabilities = usePresenterCapabilities();
  const actions = usePresenterActions();
  const library = useLibraryView('presenters', presenters.data ?? [], PRESENTERS_KEY);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const editingPresenter = library.visible.find((presenter) => presenter.id === editing) ?? null;
  const onError = (error: Error) => setMessage(error.message);
  const onSaved = () => {
    setMessage(COPY.saved);
    setEditing(null);
  };

  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} />
      {capabilities.data && (
        <Banner tone={capabilities.data.gpuAvatar ? 'info' : 'warning'}>
          {capabilities.data.gpuAvatar ? COPY.gpuOn : COPY.gpuOff}
        </Banner>
      )}
      {message && <p className={styles.muted} role="status">{message}</p>}
      <section className={styles.panel} aria-labelledby="presenter-new">
        <h2 id="presenter-new" className={styles.title}>
          {COPY.newTitle}
        </h2>
        <PresenterForm
          key={presenters.dataUpdatedAt}
          presenter={null}
          busy={actions.create.isPending}
          onSave={(input) => actions.create.mutate(input, { onSuccess: onSaved, onError })}
        />
      </section>
      {presenters.isLoading && <Skeleton variant="block" height="6rem" />}
      {presenters.isSuccess && presenters.data.length === 0 && <p className={styles.muted}>{COPY.empty}</p>}
      {library.total > 0 && <LibraryFolderBar view={library} />}
      <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
      <ul className={avatarStyles.grid}>
        {library.visible.map((presenter) => (
          <li key={presenter.id} className={avatarStyles.card} data-selected={editing === presenter.id}>
            <span className={avatarStyles.checker}>
              {presenter.portraitAssetId ? (
                <img alt="" src={assetContentUrl(presenter.portraitAssetId)} loading="lazy" />
              ) : (
                <HiOutlineUserCircle aria-hidden />
              )}
            </span>
            <div className={avatarStyles.cardHead}>
              <strong>{presenter.name}</strong>
              <span className={avatarStyles.cardActions}>
                <LibraryItemActions
                  view={library}
                  item={{ id: presenter.id, title: presenter.name }}
                  noun={COPY.noun}
                  remove={deletePresenter}
                />
              </span>
            </div>
            <div className={avatarStyles.row}>
              <span className={avatarStyles.meta}>{voiceLabel(presenter, voices.labelOf)}</span>
              <Button size="sm" variant="secondary" onClick={() => setEditing(editing === presenter.id ? null : presenter.id)}>
                {editing === presenter.id ? COPY.close : COPY.edit}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {editingPresenter && (
        <section className={styles.panel} aria-label={COPY.editTitle(editingPresenter.name)}>
          <h2 className={styles.title}>{COPY.editTitle(editingPresenter.name)}</h2>
          <PresenterForm
            key={editingPresenter.id}
            presenter={editingPresenter}
            busy={actions.update.isPending}
            onSave={(input) => actions.update.mutate({ id: editingPresenter.id, input }, { onSuccess: onSaved, onError })}
          />
        </section>
      )}
    </div>
  );
}
