'use client';

import { Chip, ChipGroup, Input, Select } from '@/common/ui';
import { HiOutlineMagnifyingGlass } from 'react-icons/hi2';
import {
  GROUP_LABEL,
  KIND_LABEL,
  SORT_LABEL,
  type GroupKey,
  type KindFilter,
  type SortKey,
} from '../lib/libraryView';
import styles from '../styles/AssetLibrary.module.css';

export interface LibraryFilters {
  query: string;
  kind: KindFilter;
  sort: SortKey;
  group: GroupKey;
  tag: string | null;
}

interface Props {
  filters: LibraryFilters;
  tags: readonly string[];
  onChange: (patch: Partial<LibraryFilters>) => void;
}

const options = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map(value => ({ value, label: labels[value] }));

/** Search, type, order, grouping and the quick tag filter. */
export default function LibraryToolbar({ filters, tags, onChange }: Props) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.toolbarRow}>
        <div className={styles.search}>
          <Input
            label="Buscar"
            hideLabel
            type="search"
            placeholder="Buscar por nombre, etiqueta, escena o proyecto"
            value={filters.query}
            trailing={<HiOutlineMagnifyingGlass aria-hidden />}
            onChange={event => onChange({ query: event.target.value })}
          />
        </div>
        <Select
          label="Ordenar"
          hideLabel
          value={filters.sort}
          options={options(SORT_LABEL)}
          onChange={event => onChange({ sort: event.target.value as SortKey })}
        />
        <Select
          label="Agrupar por"
          hideLabel
          value={filters.group}
          options={options(GROUP_LABEL).map(option => ({
            ...option,
            label: option.value === 'none' ? option.label : `Agrupar: ${option.label}`,
          }))}
          onChange={event => onChange({ group: event.target.value as GroupKey })}
        />
      </div>
      <ChipGroup label="Filtrar por tipo">
        {(Object.keys(KIND_LABEL) as KindFilter[]).map(id => (
          <Chip key={id} selected={filters.kind === id} onClick={() => onChange({ kind: id })}>
            {KIND_LABEL[id]}
          </Chip>
        ))}
      </ChipGroup>
      {(tags.length > 0 || filters.tag) && (
        <ChipGroup label="Etiquetas frecuentes" className={styles.tagFilter}>
          {filters.tag && !tags.includes(filters.tag) && (
            <Chip selected onClick={() => onChange({ tag: null })}>
              #{filters.tag}
            </Chip>
          )}
          {tags.map(tag => (
            <Chip
              key={tag}
              selected={filters.tag === tag}
              onClick={() => onChange({ tag: filters.tag === tag ? null : tag })}
            >
              #{tag}
            </Chip>
          ))}
        </ChipGroup>
      )}
    </div>
  );
}
