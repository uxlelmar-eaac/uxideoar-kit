'use client';

import { Select } from '@/common/ui';
import type { VerticalId } from '../api/creative.api';
import { useCreativeCatalog, useCreativeProfile, useSetCreativeProfile } from '../hooks/useCreative';
import styles from '../styles/Creative.module.css';

const COPY = {
  title: 'Nicho de tus videos',
  label: 'Nicho',
  hint: 'Los proyectos nuevos parten de este nicho; puedes cambiarlo en cada proyecto.',
  saved: 'Nicho guardado.',
  failed: 'No se pudo guardar el nicho.',
};

/** Profile setting: the niche new projects start from. */
export default function ProfileVerticalField() {
  const catalog = useCreativeCatalog();
  const profile = useCreativeProfile();
  const save = useSetCreativeProfile();
  const verticals = catalog.data?.verticals ?? [];
  const current = verticals.find((item) => item.id === profile.data?.vertical);
  return (
    <section className={styles.panel} aria-labelledby="profile-vertical">
      <h2 id="profile-vertical" className={styles.title}>
        {COPY.title}
      </h2>
      <Select
        id="profile-vertical-select"
        label={COPY.label}
        value={profile.data?.vertical ?? 'general'}
        disabled={!profile.data || save.isPending}
        onChange={(event) => save.mutate(event.target.value as VerticalId)}
        options={verticals.map((item) => ({ value: item.id, label: item.label }))}
      />
      <p className={styles.muted}>{current ? `${current.description} ${COPY.hint}` : COPY.hint}</p>
      <p className={styles.muted} aria-live="polite">
        {save.isSuccess ? COPY.saved : save.isError ? COPY.failed : ''}
      </p>
    </section>
  );
}
