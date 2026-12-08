'use client';

import Link from 'next/link';
import { useState } from 'react';
import { HiArrowLeft } from 'react-icons/hi2';
import { Banner, Button, Modal, Progress, Skeleton, StatusBadge } from '@/common/ui';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import {
  type AvatarShot,
  addAvatarShot,
  approveShot,
  avatarShotUrl,
  cancelAvatarQueue,
  chooseAnchor,
  planAvatarSet,
  regenerateShot,
  rejectShot,
  requestCandidates,
} from '../api/avatars.api';
import { useAvatar, useAvatarAction, useAvatarCatalog } from '../hooks/useAvatars';
import {
  AVATAR_STATUS_BADGE,
  AVATAR_STATUS_LABEL,
  avatarStep,
  candidatesOf,
  formatUsd,
  ROUTE_LABEL,
  GROUP_LABEL,
  groupShots,
  setShotsOf,
} from '../lib/avatarLabels';
import { costByRoute } from '../lib/avatarCost';
import styles from '../styles/Avatars.module.css';
import { AvatarSetPlanner } from './AvatarSetPlanner';
import { AvatarShotCard } from './AvatarShotCard';
import { AvatarGuide } from './AvatarGuide';
import { AvatarSources } from './AvatarSources';

const COPY = {
  back: 'Avatares',
  notFound: 'Este avatar no existe o no es tuyo.',
  anchorTitle: 'Elige la imagen ancla',
  anchorHint: 'El ancla fija la identidad: todas las demás tomas se generan a partir de ella.',
  more: 'Generar otras 4',
  fromPhotos: 'Usar mis fotos',
  anchor: 'Ancla',
  review: 'Revisión',
  approveAll: (count: number) => `Aprobar las ${count} por revisar`,
  queue: (count: number) => `${count} tomas en cola`,
  cancel: 'Cancelar la cola',
  cost: 'Gastado',
  costLine: (route: string, usd: string, images: number) => `${route} ${usd} en ${images} img`,
  ready:
    'Listo para usar: frontal y las 6 bocas aprobadas. Aplícalo sobre un video terminado desde la etapa Video.',
  compareTitle: 'Comparar con el ancla',
  close: 'Cerrar',
  noCandidates: 'Aún no hay candidatas.',
};

/** `/app/avatares/[id]`: anchor, set, review and extras of one avatar (AV-2.4 to AV-2.9). */
export default function AvatarStudioPage({ id }: { id: string }) {
  const avatar = useAvatar(id);
  const catalog = useAvatarCatalog();
  const [error, setError] = useState<string | null>(null);
  const [comparing, setComparing] = useState<AvatarShot | null>(null);
  const onError = (failure: Error) => setError(failure.message);
  const options = { onError, onSuccess: () => setError(null) };
  const candidates = useAvatarAction(id, (fromPhotos: boolean) =>
    requestCandidates(id, fromPhotos),
  );
  const anchor = useAvatarAction(id, (shotId: string) => chooseAnchor(id, shotId));
  const plan = useAvatarAction(
    id,
    (input: { templateId: string; add: string[]; remove: string[] }) => planAvatarSet(id, input),
  );
  const add = useAvatarAction(id, (input: { slot?: string; prompt?: string }) =>
    addAvatarShot(id, input),
  );
  const approve = useAvatarAction(id, (shotId: string) => approveShot(id, shotId));
  const reject = useAvatarAction(id, (shotId: string) => rejectShot(id, shotId));
  const regenerate = useAvatarAction(id, (input: { shotId: string; note: string }) =>
    regenerateShot(id, input.shotId, input.note || undefined),
  );
  const cancel = useAvatarAction(id, () => cancelAvatarQueue(id));
  const approveAll = useAvatarAction(id, async (shots: AvatarShot[]) => {
    let last = null;
    for (const shot of shots) last = await approveShot(id, shot.id);
    if (!last) throw new Error('Nada que aprobar.');
    return last;
  });
  const busy = [
    candidates,
    anchor,
    plan,
    add,
    approve,
    reject,
    regenerate,
    cancel,
    approveAll,
  ].some(action => action.isPending);

  if (avatar.isLoading) return <Skeleton variant="block" height="20rem" />;
  if (!avatar.data)
    return (
      <Banner tone="error">
        {avatar.error instanceof Error ? avatar.error.message : COPY.notFound}
      </Banner>
    );
  const view = avatar.data;
  const step = avatarStep(view);
  const anchorShot = view.shots.find(shot => shot.id === view.anchorShotId) ?? null;
  const set = setShotsOf(view);
  const toReview = set.filter(shot => shot.status === 'review');
  const queued = view.shots.filter(
    shot => shot.status === 'queued' || shot.status === 'generating',
  ).length;

  return (
    <div className={styles.page}>
      <StudioPageTitle title={view.name} busy={view.status === 'generating'} />
      <div className={styles.clamp}>
        <div className={styles.toolbar}>
          <div className={styles.row}>
            <Button asChild variant="ghost" size="sm" iconStart={<HiArrowLeft aria-hidden />}>
              <Link href="/app/avatares">{COPY.back}</Link>
            </Button>
            <strong>{view.name}</strong>
            <StatusBadge
              status={AVATAR_STATUS_BADGE[view.status]}
              label={AVATAR_STATUS_LABEL[view.status]}
            />
          </div>
          <span className={styles.hint}>
            {COPY.cost}: {formatUsd(view.costUsd)}
            {costByRoute(view).map(
              line =>
                ` · ${COPY.costLine(ROUTE_LABEL[line.route] ?? line.route, formatUsd(line.usd), line.images)}`,
            )}
          </span>
        </div>
        {queued > 0 && (
          <div className={styles.panel}>
            <Progress
              label={COPY.queue(queued)}
              showLabel
              value={Math.round(
                (100 * (view.shots.length - queued)) / Math.max(1, view.shots.length),
              )}
            />
            <div className={styles.row}>
              <Button
                size="sm"
                variant="secondary"
                loading={cancel.isPending}
                onClick={() => cancel.mutate(undefined, options)}
              >
                {COPY.cancel}
              </Button>
            </div>
          </div>
        )}
        {error && <Banner tone="error">{error}</Banner>}
        {step === 'ready' && <Banner tone="info">{COPY.ready}</Banner>}

        {step === 'anchor' && (
          <section className={styles.section} aria-labelledby="avatar-anchor">
            <h2 id="avatar-anchor" className={styles.sectionTitle}>
              {COPY.anchorTitle}
            </h2>
            <p className={styles.hint}>{COPY.anchorHint}</p>
            <AvatarGuide topic="anchor" />
            {candidatesOf(view).length === 0 && <p className={styles.hint}>{COPY.noCandidates}</p>}
            <ul className={styles.shotGrid}>
              {candidatesOf(view).map(shot => (
                <AvatarShotCard
                  key={shot.id}
                  avatarId={id}
                  shot={shot}
                  busy={busy}
                  actions={{
                    chooseAnchor: picked => anchor.mutate(picked.id, options),
                    regenerate: (picked, note) =>
                      regenerate.mutate({ shotId: picked.id, note }, options),
                  }}
                />
              ))}
            </ul>
            <div className={styles.row}>
              <Button
                variant="secondary"
                loading={candidates.isPending}
                disabled={busy || queued > 0}
                onClick={() => candidates.mutate(false, options)}
              >
                {COPY.more}
              </Button>
              {view.sourceCount > 0 && (
                <Button
                  variant="ghost"
                  disabled={busy || queued > 0}
                  onClick={() => candidates.mutate(true, options)}
                >
                  {COPY.fromPhotos}
                </Button>
              )}
            </div>
          </section>
        )}

        {step !== 'anchor' && anchorShot && catalog.data && (
          <div className={styles.split}>
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>{COPY.anchor}</h2>
              <span className={styles.checker}>
                <img
                  alt={COPY.anchor}
                  src={avatarShotUrl(id, anchorShot.id, anchorShot.updatedAt)}
                />
              </span>
            </div>
            <AvatarSetPlanner
              key={view.templateId}
              avatar={view}
              catalog={catalog.data}
              busy={busy}
              onPlan={input => plan.mutate(input, options)}
              onAdd={input => add.mutate(input, options)}
            />
          </div>
        )}

        {step !== 'anchor' && set.length > 0 && (
          <section className={styles.section} aria-labelledby="avatar-review">
            <div className={styles.toolbar}>
              <h2 id="avatar-review" className={styles.sectionTitle}>
                {COPY.review}
              </h2>
              {toReview.length > 1 && (
                <Button
                  size="sm"
                  loading={approveAll.isPending}
                  disabled={busy}
                  onClick={() => approveAll.mutate(toReview, options)}
                >
                  {COPY.approveAll(toReview.length)}
                </Button>
              )}
            </div>
            {groupShots(set).map(entry => (
              <div key={entry.group} className={styles.section}>
                <h3 className={styles.hint}>{GROUP_LABEL[entry.group] ?? entry.group}</h3>
                <ul className={styles.shotGrid}>
                  {entry.shots.map(shot => (
                    <AvatarShotCard
                      key={shot.id}
                      avatarId={id}
                      shot={shot}
                      busy={busy}
                      selected={shot.id === view.anchorShotId}
                      actions={{
                        approve: picked => approve.mutate(picked.id, options),
                        reject:
                          shot.id === view.anchorShotId
                            ? undefined
                            : picked => reject.mutate(picked.id, options),
                        regenerate:
                          shot.id === view.anchorShotId
                            ? undefined
                            : (picked, note) =>
                                regenerate.mutate({ shotId: picked.id, note }, options),
                        compare: shot.id === view.anchorShotId ? undefined : setComparing,
                      }}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <AvatarSources avatar={view} onError={setError} />
      </div>
      <Modal
        open={comparing !== null}
        title={COPY.compareTitle}
        size="lg"
        onClose={() => setComparing(null)}
        closeLabel={COPY.close}
      >
        {comparing && anchorShot && (
          <div className={styles.compare}>
            <span className={styles.checker}>
              <img alt={COPY.anchor} src={avatarShotUrl(id, anchorShot.id, anchorShot.updatedAt)} />
            </span>
            <span className={styles.checker}>
              <img
                alt={comparing.label}
                src={avatarShotUrl(id, comparing.id, comparing.updatedAt)}
              />
            </span>
          </div>
        )}
      </Modal>
    </div>
  );
}
