'use client';

import { Button, Input, Select } from '@/common/ui';
import React from 'react';
import type { AuditorLogLevel, AuditorLogResult } from '../types/auditor.types';
import type { AuditorFilters } from '../reception/auditor-filters.mapper';
import styles from '../styles/AuditorLogsPage.module.css';

interface AuditorLogsFiltersProps {
  drafts: AuditorFilters;
  onChange: (patch: Partial<AuditorFilters>) => void;
  onSearch: () => void;
  onReset: () => void;
}

interface AuditorLogsPurgeProps {
  purgeBeforeLocal: string;
  onPurgeChange: (value: string) => void;
  onPurge: () => void;
  isPurging: boolean;
}

/** Bloque de filtros de búsqueda (nivel, acción, actor, correlación, resultado, fechas). */
export function AuditorLogsFilters({
  drafts,
  onChange,
  onSearch,
  onReset,
}: AuditorLogsFiltersProps) {
  return (
    <div className={styles.filters} role="search" aria-label="Filtros de registros">
      <Select
        id="auditor-level"
        label="Nivel"
        value={drafts.level}
        onChange={e => onChange({ level: (e.target.value || '') as AuditorLogLevel | '' })}
        options={[
          { value: 'INFO', label: 'INFO' },
          { value: 'WARNING', label: 'WARNING' },
          { value: 'ERROR', label: 'ERROR' },
          { value: 'CRITICAL', label: 'CRITICAL' },
        ]}
        placeholder="Todos"
      />
      <Input
        id="auditor-action"
        label="Acción"
        type="text"
        placeholder="ej. auth.login"
        value={drafts.action}
        onChange={e => onChange({ action: e.target.value })}
      />
      <Input
        id="auditor-actor"
        label="ID usuario"
        type="number"
        min={1}
        placeholder="—"
        value={drafts.actorUserId}
        onChange={e => onChange({ actorUserId: e.target.value })}
      />
      <Input
        id="auditor-corr"
        label="Correlation ID"
        type="text"
        value={drafts.correlationId}
        onChange={e => onChange({ correlationId: e.target.value })}
      />
      <Select
        id="auditor-result"
        label="Resultado"
        value={drafts.result}
        onChange={e => onChange({ result: (e.target.value || '') as AuditorLogResult | '' })}
        options={[
          { value: 'SUCCESS', label: 'SUCCESS' },
          { value: 'FAILURE', label: 'FAILURE' },
          { value: 'PARTIAL', label: 'PARTIAL' },
        ]}
        placeholder="Todos"
      />
      <Input
        id="auditor-from"
        label="Desde"
        type="datetime-local"
        value={drafts.fromLocal}
        onChange={e => onChange({ fromLocal: e.target.value })}
      />
      <Input
        id="auditor-to"
        label="Hasta"
        type="datetime-local"
        value={drafts.toLocal}
        onChange={e => onChange({ toLocal: e.target.value })}
      />
      <div className={styles.actions}>
        <Button variant="primary" onClick={onSearch}>
          Buscar
        </Button>
        <Button variant="secondary" onClick={onReset}>
          Limpiar
        </Button>
      </div>
    </div>
  );
}

/** Caja de purga destructiva (solo ROOT). */
export function AuditorLogsPurge({
  purgeBeforeLocal,
  onPurgeChange,
  onPurge,
  isPurging,
}: AuditorLogsPurgeProps) {
  return (
    <div className={styles.purgeBox}>
      <h3>Purgar registros (solo ROOT)</h3>
      <p className={styles.subtitle}>
        Elimina todos los logs con fecha estrictamente anterior a la indicada.
      </p>
      <div className={styles.purgeRow}>
        <Input
          id="auditor-purge-before"
          label="Antes de"
          type="datetime-local"
          value={purgeBeforeLocal}
          onChange={e => onPurgeChange(e.target.value)}
        />
        <Button variant="danger" disabled={isPurging} onClick={onPurge}>
          {isPurging ? 'Purgando…' : 'Purgar'}
        </Button>
      </div>
    </div>
  );
}
