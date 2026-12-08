'use client';

import { useId, type ReactNode } from 'react';
import { Checkbox, Select } from '@/common/ui';
import { RangeField } from '@/modules/audio/components/RangeField';
import type { FontRef } from '@/shared/subtitle-style';
import type { SubtitleFontsView } from '../api/subtitles.api';
import styles from '../styles/Subtitles.module.css';

export function Group({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className={styles.group} open={open}>
      <summary>{title}</summary>
      <div className={styles.groupBody}>{children}</div>
    </details>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Shown next to the label, e.g. «%» or «ms». */
  unit?: string;
  onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange }: SliderProps) {
  return (
    <RangeField
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      format={current => `${Math.round(current * 100) / 100}${unit}`}
      onChange={onChange}
    />
  );
}

/** Percent slider over a 0..1 value. */
export function Opacity({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Slider
      label={label}
      value={Math.round(value * 100)}
      min={0}
      max={100}
      unit=" %"
      onChange={v => onChange(v / 100)}
    />
  );
}

export function Color({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.control}>
      <span>{label}</span>
      <input type="color" value={value} onChange={event => onChange(event.target.value)} />
    </label>
  );
}

interface ChoiceProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<T>) {
  const id = useId();
  return (
    <Select
      id={id}
      label={label}
      value={String(value)}
      options={options.map(option => ({ value: String(option.value), label: option.label }))}
      onChange={event => {
        const picked = options.find(option => String(option.value) === event.target.value);
        if (picked) onChange(picked.value);
      }}
    />
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Checkbox label={label} checked={checked} onChange={event => onChange(event.target.checked)} />
  );
}

const KIT = 'kit:';

const fontKey = (font: FontRef): string =>
  font.source === 'kit' ? KIT : `${font.source}:${font.id}`;

/** Catalog fonts, the user's own fonts and «Fuente del kit». */
export function FontPicker({
  label,
  value,
  fonts,
  allowNone = false,
  onChange,
}: {
  label: string;
  value: FontRef | null;
  fonts: SubtitleFontsView | undefined;
  allowNone?: boolean;
  onChange: (value: FontRef | null) => void;
}) {
  const id = useId();
  const families = [...new Set((fonts?.user ?? []).map(font => font.family))];
  const options = [
    ...(allowNone ? [{ value: '', label: 'La misma del texto' }] : []),
    { value: KIT, label: 'Fuente del kit de marca' },
    ...(fonts?.catalog ?? []).map(font => ({ value: `catalog:${font.id}`, label: font.label })),
    ...families.map(family => ({ value: `user:${family}`, label: `${family} (tuya)` })),
    ...(value && value.source === 'user' && !families.includes(value.id)
      ? [{ value: fontKey(value), label: `${value.id} (borrada)` }]
      : []),
  ];
  return (
    <Select
      id={id}
      label={label}
      value={value ? fontKey(value) : ''}
      options={options}
      onChange={event => {
        const raw = event.target.value;
        if (!raw) return onChange(null);
        if (raw === KIT) return onChange({ source: 'kit', id: 'kit' });
        const [source, ...rest] = raw.split(':');
        onChange({ source: source as FontRef['source'], id: rest.join(':') });
      }}
    />
  );
}
