'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ExpanderRow, BoxedList, Input } from '@/common/ui';
import {
  type Avatar,
  clearStyleReference,
  removeAvatarPhoto,
  uploadStyleReference,
} from '../api/avatars.api';
import { avatarKeys } from '../hooks/useAvatars';
import styles from '../styles/Avatars.module.css';

const COPY = {
  title: 'Fuentes y estilo',
  subtitle: (photos: number, style: boolean) =>
    `${photos} foto${photos === 1 ? '' : 's'} · ${style ? 'con' : 'sin'} referencia de estilo`,
  consent: (date: string) => `Permiso de la persona confirmado el ${date}.`,
  style: 'Cambiar la referencia de estilo',
  styleText: 'Estilo leído de la referencia',
  clear: 'Quitar referencia',
  removePhoto: (index: number) => `Quitar foto ${index + 1}`,
  description: 'Descripción',
};

/** Photos, consent and the style reference of one avatar (AV-1.10). */
export function AvatarSources({
  avatar,
  onError,
}: {
  avatar: Avatar;
  onError: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<Avatar>) => {
    setBusy(true);
    try {
      queryClient.setQueryData(avatarKeys.one(avatar.id), await task());
    } catch (failure) {
      onError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BoxedList>
      <ExpanderRow
        title={COPY.title}
        subtitle={COPY.subtitle(avatar.sourceCount, avatar.hasStyleRef)}
      >
        <div className={styles.section} style={{ padding: 'var(--space-3)' }}>
          <p className={styles.hint}>
            <strong>{COPY.description}:</strong> {avatar.description}
          </p>
          {avatar.consentAt && (
            <p className={styles.meta}>
              {COPY.consent(new Date(avatar.consentAt).toLocaleDateString('es-MX'))}
            </p>
          )}
          {avatar.sourceCount > 0 && (
            <div className={styles.row}>
              {Array.from({ length: avatar.sourceCount }, (_, index) => (
                <Button
                  key={index}
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(() => removeAvatarPhoto(avatar.id, index))}
                >
                  {COPY.removePhoto(index)}
                </Button>
              ))}
            </div>
          )}
          {avatar.stylePrompt && (
            <p className={styles.hint}>
              <strong>{COPY.styleText}:</strong> {avatar.stylePrompt}
            </p>
          )}
          <Input
            label={COPY.style}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void run(() => uploadStyleReference(avatar.id, file));
            }}
          />
          {avatar.hasStyleRef && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void run(() => clearStyleReference(avatar.id))}
            >
              {COPY.clear}
            </Button>
          )}
        </div>
      </ExpanderRow>
    </BoxedList>
  );
}
