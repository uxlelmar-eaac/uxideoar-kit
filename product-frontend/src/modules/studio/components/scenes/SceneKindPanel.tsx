'use client';

import { useEffect, useState } from 'react';
import { Chip, ChipGroup, Input, Select, Switch, Textarea } from '@/common/ui';
import { sceneKindsCopy as COPY } from '../../i18n/sceneKinds.es';
import {
  SCENE_ICONS,
  SCENE_KINDS,
  SPEC_CHOICES,
  listOfNumbers,
  listOfText,
  type SceneIcon,
  type SceneKind,
  type SceneSpec,
} from '../../lib/sceneKind';
import type { StudioScene } from '../../lib/studioScene';
import styles from '../../styles/ScenesWorkspace.module.css';

type SceneKindPanelProps = {
  scene: StudioScene;
  disabled?: boolean;
  onChange: (patch: Pick<StudioScene, 'kind' | 'spec'>) => void;
};

type ChoiceField = keyof typeof COPY.options;

/** A list typed as text: kept as typed while editing, parsed when the field loses focus. */
function ListField({
  label,
  value,
  multiline,
  disabled,
  parse,
  onCommit,
}: {
  label: string;
  value: readonly (string | number)[] | undefined;
  multiline?: boolean;
  disabled: boolean;
  parse: (text: string) => (string | number)[];
  onCommit: (items: (string | number)[]) => void;
}) {
  const shown = (value ?? []).join(multiline ? '\n' : ', ');
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const commit = () => onCommit(parse(draft));
  return multiline ? (
    <Textarea disabled={disabled} hint={COPY.emptyHint} label={label} onBlur={commit} onChange={event => setDraft(event.target.value)} rows={3} value={draft} />
  ) : (
    <Input disabled={disabled} hint={COPY.emptyHint} label={label} onBlur={commit} onChange={event => setDraft(event.target.value)} value={draft} />
  );
}

/** How the selected scene is animated in a rich render, and the detail its engine reads. */
export default function SceneKindPanel({ scene, disabled = false, onChange }: SceneKindPanelProps) {
  const kind: SceneKind = scene.kind ?? 'still';
  const spec: SceneSpec = scene.spec ?? {};
  // Raw while typing (spaces survive); storage and the render payload clean it.
  const set = (field: string, value: unknown) => onChange({ kind, spec: { ...spec, [field]: value } });
  const text = (field: string, label: string, max: number, rows?: number) =>
    rows ? (
      <Textarea disabled={disabled} hint={COPY.emptyHint} label={label} maxLength={max} onChange={event => set(field, event.target.value)} rows={rows} value={typeof spec[field] === 'string' ? (spec[field] as string) : ''} />
    ) : (
      <Input disabled={disabled} hint={COPY.emptyHint} label={label} maxLength={max} onChange={event => set(field, event.target.value)} value={typeof spec[field] === 'string' ? (spec[field] as string) : ''} />
    );
  const choice = (field: ChoiceField) => {
    const allowed = (SPEC_CHOICES as Record<string, Record<string, readonly string[]>>)[kind]?.[field] ?? [];
    const labels = COPY.options[field] as Record<string, string>;
    return (
      <Select
        disabled={disabled}
        label={COPY.fields[field]}
        onChange={event => set(field, event.target.value || undefined)}
        options={allowed.map(value => ({ value, label: labels[value] ?? value }))}
        placeholder={COPY.emptyHint}
        value={typeof spec[field] === 'string' ? (spec[field] as string) : ''}
      />
    );
  };
  const iconPicker = (field: 'icons' | 'props', max: number) => {
    const picked = Array.isArray(spec[field]) ? (spec[field] as SceneIcon[]) : [];
    return (
      <div className={styles.panelStack}>
        <span className={styles.hint}>
          {COPY.fields[field]} · {COPY.iconsMax(max)}
        </span>
        <ChipGroup label={COPY.fields[field]}>
          {SCENE_ICONS.map(icon => {
            const selected = picked.includes(icon);
            return (
              <Chip
                disabled={disabled || (!selected && picked.length >= max)}
                key={icon}
                onClick={() => set(field, selected ? picked.filter(item => item !== icon) : [...picked, icon])}
                selected={selected}
              >
                {COPY.icons[icon]}
              </Chip>
            );
          })}
        </ChipGroup>
      </div>
    );
  };
  const list = (field: string, label: string, multiline: boolean, numeric = false) => (
    <ListField
      disabled={disabled}
      label={label}
      multiline={multiline}
      onCommit={items => set(field, items)}
      parse={numeric ? listOfNumbers : listOfText}
      value={Array.isArray(spec[field]) ? (spec[field] as (string | number)[]) : undefined}
    />
  );
  const stat = (spec.stat ?? {}) as { value?: string; label?: string };
  const [statDraft, setStatDraft] = useState(stat);
  useEffect(() => setStatDraft((spec.stat ?? {}) as { value?: string; label?: string }), [scene.id, spec.stat]);
  const commitStat = (next: { value?: string; label?: string }) => {
    setStatDraft(next);
    if (next.value?.trim() && next.label?.trim()) set('stat', next);
  };

  const fields: Record<SceneKind, React.ReactNode> = {
    still: null,
    'motion-graphics': (
      <>
        {choice('layout')}
        {text('headline', COPY.fields.headline, 90)}
        {spec.layout === 'bullets' && list('bullets', COPY.fields.bullets, true)}
        {spec.layout === 'stat' && (
          <div className={styles.row}>
            <Input disabled={disabled} label={COPY.fields.statValue} maxLength={16} onChange={event => commitStat({ ...statDraft, value: event.target.value })} value={statDraft.value ?? ''} />
            <Input disabled={disabled} label={COPY.fields.statLabel} maxLength={60} onChange={event => commitStat({ ...statDraft, label: event.target.value })} value={statDraft.label ?? ''} />
          </div>
        )}
      </>
    ),
    whiteboard: (
      <>
        {text('headline', COPY.fields.headline, 90)}
        {iconPicker('icons', 4)}
        <Switch checked={spec.handwriting !== false} disabled={disabled} label={COPY.fields.handwriting} onChange={event => set('handwriting', event.target.checked)} />
      </>
    ),
    cartoon: (
      <>
        {choice('character')}
        {choice('mood')}
        {choice('action')}
        {choice('setting')}
        {text('speech', COPY.fields.speech, 90)}
        {iconPicker('props', 3)}
      </>
    ),
    diagram: (
      <>
        {choice('chart')}
        {text('title', COPY.fields.title, 90)}
        {spec.chart === 'formula' ? text('formula', COPY.fields.formula, 120) : null}
        {spec.chart === 'flow' || spec.chart === 'timeline' ? list('steps', COPY.fields.steps, true) : null}
        {spec.chart !== 'formula' && spec.chart !== 'flow' && spec.chart !== 'timeline' ? (
          <>
            {list('labels', COPY.fields.labels, false)}
            {list('values', COPY.fields.values, false, true)}
            {text('unit', COPY.fields.unit, 12)}
          </>
        ) : null}
      </>
    ),
    'ai-video': (
      <>
        {choice('style')}
        {text('prompt', COPY.fields.prompt, 600, 3)}
      </>
    ),
    avatar: (
      <>
        {choice('presenter')}
        {spec.presenter === 'portrait' ? (
          <Input
            disabled={disabled}
            inputMode="numeric"
            label={COPY.fields.portraitAssetId}
            onChange={event => set('portraitAssetId', Number(event.target.value) || undefined)}
            type="number"
            value={typeof spec.portraitAssetId === 'number' ? spec.portraitAssetId : ''}
          />
        ) : (
          choice('character')
        )}
      </>
    ),
  };

  return (
    <div className={styles.panelStack}>
      <Select
        disabled={disabled}
        hint={COPY.kindHint}
        label={COPY.kind}
        onChange={event => {
          const next = event.target.value as SceneKind;
          onChange(next === 'still' ? { kind: undefined, spec: undefined } : { kind: next, spec: next === kind ? spec : {} });
        }}
        options={SCENE_KINDS.map(value => ({ value, label: COPY.kinds[value] }))}
        value={kind}
      />
      <span className={styles.hint}>{COPY.kindDescriptions[kind]}</span>
      {fields[kind]}
    </div>
  );
}
