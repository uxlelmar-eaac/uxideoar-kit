'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HiOutlineUserCircle, HiPlus } from 'react-icons/hi2';
import { Button, Chip, ChipGroup, Skeleton, StatusBadge, StatusPage } from '@/common/ui';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import {
  type Avatar,
  avatarShotUrl,
  deleteAvatar,
  duplicateAvatar,
  updateAvatar,
} from '../api/avatars.api';
import { avatarKeys, useAvatarList } from '../hooks/useAvatars';
import { AVATAR_STATUS_BADGE, AVATAR_STATUS_LABEL, formatUsd } from '../lib/avatarLabels';
import styles from '../styles/Avatars.module.css';
import AvatarCreateDialog from './AvatarCreateDialog';

const COPY = {
  title: 'Avatares',
  create: 'Nuevo avatar',
  active: 'Activos',
  archived: 'Archivados',
  view: 'Mostrar',
  emptyTitle: 'Todavía no hay avatares',
  emptyDescription:
    'Un avatar es un personaje visual con su set de tomas (ángulos, bocas, expresiones y poses) con fondo transparente, para ponerlo encima de un video terminado como stop motion.',
  emptyArchived: 'No tienes avatares archivados.',
  emptyPlace: 'No hay avatares en esta carpeta.',
  loadError: 'No se pudieron cargar tus avatares.',
  noun: 'avatar',
  duplicate: 'Duplicar',
  duplicated: 'Se creó una copia del avatar.',
  archive: 'Archivar',
  archivedDone: 'Avatar archivado.',
  restore: 'Restaurar',
  restored: 'Avatar restaurado.',
};

export const avatarHref = (id: string) => `/app/avatares/${id}`;

function AvatarCard({ avatar, actions }: { avatar: Avatar; actions: React.ReactNode }) {
  return (
    <li className={styles.card}>
      <span className={styles.checker}>
        {avatar.coverShotId ? (
          <img
            alt=""
            src={avatarShotUrl(avatar.id, avatar.coverShotId, avatar.coverVersion)}
            loading="lazy"
          />
        ) : (
          <HiOutlineUserCircle aria-hidden />
        )}
      </span>
      <div className={styles.cardHead}>
        <Link className={styles.cardLink} href={avatarHref(avatar.id)}>
          {avatar.name}
        </Link>
        <span className={styles.cardActions}>{actions}</span>
      </div>
      <div className={styles.row}>
        <StatusBadge
          status={AVATAR_STATUS_BADGE[avatar.status]}
          label={AVATAR_STATUS_LABEL[avatar.status]}
        />
        <span className={styles.meta}>
          {avatar.counts.approved}/{avatar.counts.total} tomas · {formatUsd(avatar.costUsd)}
        </span>
      </div>
    </li>
  );
}

/** `/app/avatares`: the avatar gallery, filed in library folders (avatar entity only). */
export default function AvatarsPage() {
  const router = useRouter();
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const list = useAvatarList(archived);
  const items = list.data ?? [];
  const library = useLibraryView('avatars', items, avatarKeys.list(archived));
  const extras = (avatar: Avatar) => [
    { label: COPY.duplicate, success: COPY.duplicated, run: () => duplicateAvatar(avatar.id) },
    archived
      ? {
          label: COPY.restore,
          success: COPY.restored,
          run: () => updateAvatar(avatar.id, { archived: false }),
        }
      : {
          label: COPY.archive,
          success: COPY.archivedDone,
          run: () => updateAvatar(avatar.id, { archived: true }),
        },
  ];

  return (
    <div className={styles.page}>
      <StudioPageTitle title={COPY.title} busy={list.isFetching && !list.isLoading} />
      <div className={styles.clamp}>
        <div className={styles.toolbar}>
          <ChipGroup label={COPY.view}>
            <Chip selected={!archived} onClick={() => setArchived(false)}>
              {COPY.active}
            </Chip>
            <Chip selected={archived} onClick={() => setArchived(true)}>
              {COPY.archived}
            </Chip>
          </ChipGroup>
          <Button iconStart={<HiPlus aria-hidden />} onClick={() => setCreating(true)}>
            {COPY.create}
          </Button>
        </div>
        {list.isError && (
          <p role="alert" className={styles.error}>
            {list.error instanceof Error ? list.error.message : COPY.loadError}
          </p>
        )}
        {list.isLoading && <Skeleton variant="block" height="14rem" />}
        {list.isSuccess && items.length === 0 && (
          <StatusPage
            compact
            icon={<HiOutlineUserCircle />}
            title={archived ? COPY.emptyArchived : COPY.emptyTitle}
            description={archived ? undefined : COPY.emptyDescription}
          >
            {!archived && <Button onClick={() => setCreating(true)}>{COPY.create}</Button>}
          </StatusPage>
        )}
        {items.length > 0 && (
          <section className={styles.section} aria-label={COPY.title}>
            <LibraryFolderBar view={library} />
            <ul className={styles.grid}>
              {library.visible.map(avatar => (
                <AvatarCard
                  key={avatar.id}
                  avatar={avatar}
                  actions={
                    <LibraryItemActions
                      view={library}
                      item={{ id: avatar.id, title: avatar.name }}
                      noun={COPY.noun}
                      remove={deleteAvatar}
                      canDuplicate={false}
                      extras={extras(avatar)}
                    />
                  }
                />
              ))}
            </ul>
            <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
          </section>
        )}
      </div>
      <AvatarCreateDialog
        open={creating}
        folderId={library.place.kind === 'folder' ? library.place.id : null}
        onClose={() => setCreating(false)}
        onCreated={avatar => router.push(avatarHref(avatar.id))}
      />
    </div>
  );
}
