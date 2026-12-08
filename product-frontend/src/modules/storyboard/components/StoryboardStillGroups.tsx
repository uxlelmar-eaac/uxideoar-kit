'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { groupStillsByStoryboard, stillDisplayName, type GroupableStill } from '../lib/stillGroups';
import { storyboardHref } from '../lib/storyboardLabels';
import styles from '../styles/Storyboard.module.css';

const LOOSE_STILLS_PREVIEW = 12;

const COPY = {
  title: 'Tus imágenes',
  hint: 'Agrupadas por guion gráfico y escena; cada nombre sigue «Guion gráfico · Escena 03».',
  empty: 'Todavía no hay imágenes en tu biblioteca.',
  open: 'Abrir guion gráfico',
  loose: 'Sin guion gráfico',
  looseHint: 'Subidas o generadas que aún no están en ninguna escena.',
  showAll: (count: number) => `Ver las ${count}`,
  showLess: 'Ver menos',
  count: (count: number) => (count === 1 ? '1 imagen' : `${count} imágenes`),
  scenes: (count: number) => (count === 1 ? '1 escena' : `${count} escenas`),
};

function StillTile({ still, label, isVariant }: { still: GroupableStill; label: string; isVariant?: boolean }) {
  const name = stillDisplayName(still);
  return (
    <li className={styles.still} data-variant={isVariant ? 'true' : undefined}>
      <a href={still.url} target="_blank" rel="noreferrer" title={name}>
        <img alt={name} src={still.url} loading="lazy" />
      </a>
      <span className={styles.stillLabel}>{label}</span>
    </li>
  );
}

/** «Tus imágenes» on the scenes page: stills grouped by storyboard and scene, then the loose ones. */
export function StoryboardStillGroups({
  stills,
  storyboardOrder,
  isLoading,
}: {
  stills: readonly GroupableStill[];
  storyboardOrder: readonly string[];
  isLoading: boolean;
}) {
  const [showAllLoose, setShowAllLoose] = useState(false);
  const groups = groupStillsByStoryboard(stills, storyboardOrder);
  const looseShown = showAllLoose ? groups.loose : groups.loose.slice(0, LOOSE_STILLS_PREVIEW);
  return (
    <section className={styles.library} aria-labelledby="storyboard-library">
      <h2 id="storyboard-library" className={styles.sectionTitle}>
        {COPY.title}
      </h2>
      {stills.length === 0 ? (
        !isLoading && <p className={styles.hint}>{COPY.empty}</p>
      ) : (
        <p className={styles.hint}>{COPY.hint}</p>
      )}
      {groups.storyboards.map((board, index) => (
        <details key={board.storyboardId} className={styles.stillGroup} open={index === 0}>
          <summary className={styles.stillGroupSummary}>
            <span className={styles.stillGroupTitle}>{board.storyboardTitle}</span>
            <span className={styles.hint}>
              {COPY.scenes(board.scenes.length)} · {COPY.count(board.stillCount)}
            </span>
          </summary>
          <div className={styles.stillGroupBody}>
            {board.scenes.map((scene) => (
              <ul key={scene.sceneNumber} className={styles.stills} aria-label={scene.stills[0]?.label}>
                {scene.stills.map((entry) => (
                  <StillTile key={entry.still.id} still={entry.still} label={entry.label} isVariant={entry.isVariant} />
                ))}
              </ul>
            ))}
            <Link className={styles.stillGroupLink} href={storyboardHref(board.storyboardId)}>
              {COPY.open} <HiChevronRight aria-hidden />
            </Link>
          </div>
        </details>
      ))}
      {groups.loose.length > 0 && (
        <details className={styles.stillGroup} open={groups.storyboards.length === 0}>
          <summary className={styles.stillGroupSummary}>
            <span className={styles.stillGroupTitle}>{COPY.loose}</span>
            <span className={styles.hint}>{COPY.count(groups.loose.length)}</span>
          </summary>
          <div className={styles.stillGroupBody}>
            <p className={styles.hint}>{COPY.looseHint}</p>
            <ul className={styles.stills}>
              {looseShown.map((still) => (
                <StillTile key={still.id} still={still} label={stillDisplayName(still)} />
              ))}
            </ul>
            {groups.loose.length > LOOSE_STILLS_PREVIEW && (
              <Button size="sm" variant="secondary" onClick={() => setShowAllLoose((shown) => !shown)}>
                {showAllLoose ? COPY.showLess : COPY.showAll(groups.loose.length)}
              </Button>
            )}
          </div>
        </details>
      )}
    </section>
  );
}
