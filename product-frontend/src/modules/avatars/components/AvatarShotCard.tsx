'use client';

import { useState } from 'react';
import { HiOutlinePhoto } from 'react-icons/hi2';
import { Button, Input, Progress, StatusBadge } from '@/common/ui';
import { type AvatarShot, avatarShotUrl } from '../api/avatars.api';
import {
  formatUsd,
  isBusy,
  percent,
  ROUTE_LABEL,
  SHOT_STATUS_BADGE,
  SHOT_STATUS_LABEL,
} from '../lib/avatarLabels';
import styles from '../styles/Avatars.module.css';

const COPY = {
  approve: 'Aprobar',
  reject: 'Descartar',
  regenerate: 'Regenerar',
  note: 'Corrección (opcional)',
  notePlaceholder: 'Ej.: boca más abierta, sin sombra',
  send: 'Regenerar con nota',
  compare: 'Comparar con el ancla',
  anchor: 'Elegir como ancla',
  likeness: 'Parecido',
};

export interface ShotActions {
  approve?: (shot: AvatarShot) => void;
  reject?: (shot: AvatarShot) => void;
  regenerate?: (shot: AvatarShot, note: string) => void;
  compare?: (shot: AvatarShot) => void;
  chooseAnchor?: (shot: AvatarShot) => void;
}

/** One shot on a checkerboard so the transparency shows, with its review actions (AV-2.7). */
export function AvatarShotCard({
  avatarId,
  shot,
  actions,
  busy,
  selected,
}: {
  avatarId: string;
  shot: AvatarShot;
  actions: ShotActions;
  busy: boolean;
  selected?: boolean;
}) {
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState(shot.note ?? '');
  const working = isBusy(shot);
  const meta = [
    shot.provider ? (ROUTE_LABEL[shot.provider] ?? shot.provider) : null,
    shot.costUsd ? formatUsd(shot.costUsd) : null,
    shot.similarity !== null && shot.group !== 'candidate'
      ? `${COPY.likeness} ${percent(shot.similarity)}`
      : null,
  ].filter(Boolean);
  return (
    <li className={styles.card} data-selected={selected ? 'true' : undefined}>
      <span className={styles.checker}>
        {shot.hasImage ? (
          <img
            alt={shot.label}
            src={avatarShotUrl(avatarId, shot.id, shot.updatedAt)}
            loading="lazy"
          />
        ) : (
          <HiOutlinePhoto aria-hidden />
        )}
      </span>
      <div className={styles.cardHead}>
        <strong>{shot.label}</strong>
        <StatusBadge
          status={SHOT_STATUS_BADGE[shot.status]}
          label={SHOT_STATUS_LABEL[shot.status]}
        />
      </div>
      {working && <Progress label={SHOT_STATUS_LABEL[shot.status]} />}
      {meta.length > 0 && <p className={styles.meta}>{meta.join(' · ')}</p>}
      {shot.validation?.warning && <p className={styles.warning}>{shot.validation.warning}</p>}
      {shot.failureReason && shot.status === 'failed' && (
        <p className={styles.error}>{shot.failureReason}</p>
      )}
      {!working && (
        <div className={styles.actions}>
          {actions.chooseAnchor && shot.hasImage && (
            <Button size="sm" disabled={busy} onClick={() => actions.chooseAnchor?.(shot)}>
              {COPY.anchor}
            </Button>
          )}
          {actions.approve && shot.status === 'review' && (
            <Button size="sm" disabled={busy} onClick={() => actions.approve?.(shot)}>
              {COPY.approve}
            </Button>
          )}
          {actions.regenerate && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => setNoting(value => !value)}
            >
              {COPY.regenerate}
            </Button>
          )}
          {actions.compare && shot.hasImage && (
            <Button size="sm" variant="ghost" onClick={() => actions.compare?.(shot)}>
              {COPY.compare}
            </Button>
          )}
          {actions.reject && shot.status !== 'approved' && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => actions.reject?.(shot)}
            >
              {COPY.reject}
            </Button>
          )}
        </div>
      )}
      {noting && !working && (
        <form
          className={styles.section}
          onSubmit={event => {
            event.preventDefault();
            actions.regenerate?.(shot, note);
            setNoting(false);
          }}
        >
          <Input
            label={COPY.note}
            placeholder={COPY.notePlaceholder}
            value={note}
            maxLength={300}
            onChange={event => setNote(event.target.value)}
          />
          <Button size="sm" type="submit" disabled={busy}>
            {COPY.send}
          </Button>
        </form>
      )}
    </li>
  );
}
