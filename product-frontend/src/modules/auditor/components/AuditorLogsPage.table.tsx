'use client';

import { Button } from '@/common/ui';
import React from 'react';
import type {
  AuditorLogListItem,
  AuditorLogsListResponse,
} from '../types/auditor.types';
import styles from '../styles/AuditorLogsPage.module.css';

function levelClass(level: string): string {
  const k = `level${level}` as keyof typeof styles;
  return styles[k] ?? '';
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

interface AuditorLogsTableProps {
  data: AuditorLogsListResponse | undefined;
  isPending: boolean;
}

/** Tabla de registros (con estados de carga y vacío). */
export function AuditorLogsTable({ data, isPending }: AuditorLogsTableProps) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Nivel</th>
            <th>Acción</th>
            <th>Resultado</th>
            <th>Actor</th>
            <th>Correlación</th>
            <th>Módulo</th>
            <th>Mensaje</th>
            <th>Contexto</th>
          </tr>
        </thead>
        <tbody>
          {isPending ? (
            <tr>
              <td colSpan={9}>Cargando…</td>
            </tr>
          ) : !data?.items.length ? (
            <tr>
              <td colSpan={9}>Sin registros.</td>
            </tr>
          ) : (
            data.items.map((row: AuditorLogListItem) => (
              <tr key={row.id}>
                <td className={styles.mono}>{formatWhen(row.createdAt)}</td>
                <td className={levelClass(row.level)}>{row.level}</td>
                <td className={styles.mono}>{row.action}</td>
                <td>{row.result}</td>
                <td>
                  {row.actorEmail ?? '—'}
                  {row.actorUserId != null ? (
                    <span className={styles.mono}> ({row.actorUserId})</span>
                  ) : null}
                </td>
                <td className={styles.mono}>{row.correlationId ?? '—'}</td>
                <td>{row.module ?? '—'}</td>
                <td>{row.message ?? '—'}</td>
                <td className={styles.contextCell}>
                  {row.context != null
                    ? JSON.stringify(row.context).slice(0, 500)
                    : '—'}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface AuditorLogsPaginationProps {
  data: AuditorLogsListResponse | undefined;
  onPrev: () => void;
  onNext: () => void;
}

/** Paginación de la tabla. */
export function AuditorLogsPagination({
  data,
  onPrev,
  onNext,
}: AuditorLogsPaginationProps) {
  if (!data) return null;
  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className={styles.pagination}>
      <span>
        Página {data.page} de {totalPages} · {data.total} registro(s)
      </span>
      <Button variant="secondary"
        disabled={data.page <= 1}
        onClick={onPrev}
      >
        Anterior
      </Button>
      <Button variant="secondary"
        disabled={data.page >= totalPages}
        onClick={onNext}
      >
        Siguiente
      </Button>
    </div>
  );
}
