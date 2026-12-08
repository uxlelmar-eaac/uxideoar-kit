'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Button, Chip, Input, Select } from '@/common/ui';
import { type Avatar, type AvatarCatalog, estimateAvatarCost } from '../api/avatars.api';
import { formatUsd, ROUTE_LABEL } from '../lib/avatarLabels';
import styles from '../styles/Avatars.module.css';

const COPY = {
  title: 'Set de tomas',
  template: 'Plantilla',
  hint: 'Toca una toma para quitarla o agregarla. Frontal y las 6 bocas siempre van: son el mínimo para el lip-sync.',
  generate: (count: number) => `Generar ${count} tomas`,
  nothing: 'Todas las tomas del set ya existen.',
  cost: (usd: string, route: string) => `Costo estimado: ${usd} con ${route}.`,
  free: 'Sin costo con tu servidor GPU.',
  extraTitle: 'Tomas extra',
  extraSlot: 'Toma del catálogo',
  pick: 'Elige una toma',
  free_: 'O describe una toma libre',
  freePlaceholder: 'Ej.: sosteniendo un micrófono, de perfil',
  add: 'Agregar toma',
  sheet: 'Hoja de personaje',
};

export interface SetPlannerProps {
  avatar: Avatar;
  catalog: AvatarCatalog;
  busy: boolean;
  onPlan: (input: { templateId: string; add: string[]; remove: string[] }) => void;
  onAdd: (input: { slot?: string; prompt?: string }) => void;
}

/** Template editor with live cost estimate (AV-2.5, AV-5.1), plus extra and free shots (AV-2.8, AV-2.9). */
export function AvatarSetPlanner({ avatar, catalog, busy, onPlan, onAdd }: SetPlannerProps) {
  const [templateId, setTemplateId] = useState(avatar.templateId);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [extraSlot, setExtraSlot] = useState('');
  const [freePrompt, setFreePrompt] = useState('');
  const labels = useMemo(
    () => new Map(catalog.shots.map(shot => [shot.slot, shot.label])),
    [catalog.shots],
  );
  const template = catalog.templates.find(item => item.id === templateId) ?? catalog.templates[0];
  const planned = [
    ...new Set([...(template?.slots ?? []), ...catalog.readySlots, ...added]),
  ].filter(slot => !removed.includes(slot));
  const existing = new Set(
    avatar.shots
      .filter(shot => shot.status !== 'failed' && shot.status !== 'rejected')
      .map(shot => shot.slot),
  );
  const missing = planned.filter(slot => !existing.has(slot));
  const estimate = useQuery({
    queryKey: ['avatars', avatar.id, 'estimate', missing.length],
    queryFn: () => estimateAvatarCost(avatar.id, missing.length),
    enabled: missing.length > 0,
  });
  const route = estimate.data?.routes[0];
  const toggle = (slot: string) => {
    if (catalog.readySlots.includes(slot)) return;
    if (planned.includes(slot)) {
      setRemoved(list => [...list, slot]);
      setAdded(list => list.filter(item => item !== slot));
    } else {
      setRemoved(list => list.filter(item => item !== slot));
      setAdded(list => [...list, slot]);
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="avatar-set">
      <h2 id="avatar-set" className={styles.sectionTitle}>
        {COPY.title}
      </h2>
      <Select
        label={COPY.template}
        value={templateId}
        options={catalog.templates.map(item => ({ value: item.id, label: item.label }))}
        onChange={event => {
          setTemplateId(event.target.value);
          setRemoved([]);
          setAdded([]);
        }}
      />
      <p className={styles.hint}>{COPY.hint}</p>
      <div className={styles.slotChips}>
        {catalog.shots.map(shot => (
          <Chip
            key={shot.slot}
            selected={planned.includes(shot.slot)}
            disabled={catalog.readySlots.includes(shot.slot)}
            onClick={() => toggle(shot.slot)}
          >
            {shot.label}
          </Chip>
        ))}
      </div>
      <div className={styles.row}>
        <Button
          loading={busy}
          disabled={missing.length === 0}
          onClick={() => onPlan({ templateId, add: added, remove: removed })}
        >
          {missing.length === 0 ? COPY.nothing : COPY.generate(missing.length)}
        </Button>
        {estimate.data && route && (
          <span className={styles.hint}>
            {route.costUsd === 0
              ? COPY.free
              : COPY.cost(formatUsd(estimate.data.totalUsd), ROUTE_LABEL[route.id] ?? route.id)}
          </span>
        )}
      </div>
      <h3 className={styles.sectionTitle}>{COPY.extraTitle}</h3>
      <div className={styles.formGrid}>
        <Select
          label={COPY.extraSlot}
          value={extraSlot}
          placeholder={COPY.pick}
          options={catalog.shots
            .filter(shot => !existing.has(shot.slot))
            .map(shot => ({ value: shot.slot, label: labels.get(shot.slot) ?? shot.slot }))}
          onChange={event => setExtraSlot(event.target.value)}
        />
        <Input
          label={COPY.free_}
          placeholder={COPY.freePlaceholder}
          value={freePrompt}
          maxLength={400}
          onChange={event => setFreePrompt(event.target.value)}
        />
      </div>
      <div className={styles.row}>
        <Button
          variant="secondary"
          disabled={busy || (!extraSlot && freePrompt.trim().length < 3)}
          onClick={() => {
            onAdd(freePrompt.trim() ? { prompt: freePrompt.trim() } : { slot: extraSlot });
            setFreePrompt('');
            setExtraSlot('');
          }}
        >
          {COPY.add}
        </Button>
        {!existing.has('sheet') && (
          <Button variant="ghost" disabled={busy} onClick={() => onAdd({ slot: 'sheet' })}>
            {COPY.sheet}
          </Button>
        )}
      </div>
    </section>
  );
}
