'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Select } from '@/common/ui';
import type { Avatar, AvatarShot } from '@/modules/avatars/api/avatars.api';
import { useAvatarList } from '@/modules/avatars/hooks/useAvatars';
import { portraitFromAvatarShot } from '../api/creative.api';
import styles from '../styles/Creative.module.css';

const NOTHING_PICKED = '';
const MOUTH_SLOT_PREFIX = 'mouth_';

const COPY = {
  label: 'Usar un avatar ya creado',
  pick: 'Elige un avatar',
  copying: 'Poniendo el retrato del avatar…',
  copied: (name: string) => `Retrato tomado del avatar «${name}».`,
  noAvatars: 'Aún no tienes avatares con tomas aprobadas.',
  openAvatars: 'Ir a Avatares',
};

const isPortraitShot = (shot: AvatarShot): boolean =>
  shot.status === 'approved' && shot.hasImage && !shot.slot.startsWith(MOUTH_SLOT_PREFIX);

/** The avatar's face for a portrait: its cover, else its anchor, else any approved shot. */
export function portraitShotOf(avatar: Avatar): AvatarShot | null {
  const usable = avatar.shots.filter(isPortraitShot);
  return (
    usable.find((shot) => shot.id === avatar.coverShotId) ??
    usable.find((shot) => shot.id === avatar.anchorShotId) ??
    usable[0] ??
    null
  );
}

/** Picks an existing avatar as the presenter's portrait (copied to the library, not linked). */
export default function PresenterAvatarPicker({
  id,
  onPicked,
}: {
  id: string;
  onPicked: (assetId: number) => void;
}) {
  const queryClient = useQueryClient();
  const avatars = useAvatarList();
  const [avatarId, setAvatarId] = useState(NOTHING_PICKED);
  const [note, setNote] = useState<string | null>(null);
  const withPortrait = (avatars.data ?? []).filter((avatar) => portraitShotOf(avatar) !== null);

  const copy = useMutation({
    mutationFn: (avatar: Avatar) => portraitFromAvatarShot(avatar.id, portraitShotOf(avatar)!.id),
    onSuccess: (asset, avatar) => {
      void queryClient.invalidateQueries({ queryKey: ['studio-library', 'assets'] });
      setNote(COPY.copied(avatar.name));
      onPicked(asset.id);
    },
    onError: (error: Error) => setNote(error.message),
  });

  if (avatars.isSuccess && withPortrait.length === 0) {
    return (
      <p className={styles.muted}>
        {COPY.noAvatars} <Link href="/app/avatares">{COPY.openAvatars}</Link>
      </p>
    );
  }

  const pick = (nextId: string) => {
    setAvatarId(nextId);
    const avatar = withPortrait.find((entry) => entry.id === nextId);
    if (avatar) copy.mutate(avatar);
  };

  return (
    <div>
      <Select
        id={`presenter-avatar-${id}`}
        label={COPY.label}
        value={avatarId}
        disabled={copy.isPending}
        onChange={(event) => pick(event.target.value)}
        options={[
          { value: NOTHING_PICKED, label: COPY.pick },
          ...withPortrait.map((avatar) => ({ value: avatar.id, label: avatar.name })),
        ]}
      />
      {(copy.isPending || note) && (
        <p className={styles.muted} role="status">
          {copy.isPending ? COPY.copying : note}
        </p>
      )}
    </div>
  );
}
