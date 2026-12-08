'use client';

import { describeApiError } from '@/common/api/ApiError';
import { ConfirmDialog } from '@/common/notifications/ConfirmDialog';
import { useNotification } from '@/common/notifications/useNotification';
import { useManagerCurrentUser } from '@/modules/manager/hooks/useManagerCurrentUser';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useMemo, useState } from 'react';
import { purgeAuditorLogsBefore } from '../api/auditor-logs.api';
import { useAuditorLogs } from '../hooks/useAuditorLogs';
import { auditorQueryKeys } from '../model/auditor.query-keys';
import {
  buildAuditorQueryParams,
  EMPTY_AUDITOR_FILTERS,
  normalizeRole,
  type AuditorFilters,
} from '../reception/auditor-filters.mapper';
import styles from '../styles/AuditorLogsPage.module.css';
import { AuditorLogsFilters, AuditorLogsPurge } from './AuditorLogsPage.filters';
import { AuditorLogsPagination, AuditorLogsTable } from './AuditorLogsPage.table';

/** Página de auditoría: filtros + tabla + purga ROOT. Composición fina (R-19). */
export default function AuditorLogsPage() {
  const { notify } = useNotification();
  const queryClient = useQueryClient();
  const { data: client } = useManagerCurrentUser();

  const isRoot = normalizeRole(client) === 'ROOT';

  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const [drafts, setDrafts] = useState<AuditorFilters>(EMPTY_AUDITOR_FILTERS);
  const [applied, setApplied] =
    useState<AuditorFilters>(EMPTY_AUDITOR_FILTERS);

  const [purgeBeforeLocal, setPurgeBeforeLocal] = useState('');
  /** Fecha límite ya normalizada a ISO, a la espera de confirmación. */
  const [purgeConfirmIso, setPurgeConfirmIso] = useState<string | null>(null);

  const patchDrafts = useCallback((patch: Partial<AuditorFilters>) => {
    setDrafts(prev => ({ ...prev, ...patch }));
  }, []);

  const queryParams = useMemo(
    () => buildAuditorQueryParams(applied, page, limit),
    [page, limit, applied],
  );

  const { data, isPending, isError, error } = useAuditorLogs(queryParams);

  const purgeMutation = useMutation({
    mutationFn: (beforeIso: string) => purgeAuditorLogsBefore(beforeIso),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: auditorQueryKeys.all });
      notify(`Se eliminaron ${res.deleted} registro(s).`, 'success');
    },
    onError: (err: unknown) => {
      notify(describeApiError(err, 'No se pudo purgar'), 'error');
    },
  });

  const handleSearch = useCallback(() => {
    setApplied(drafts);
    setPage(1);
  }, [drafts]);

  const handleResetFilters = useCallback(() => {
    setDrafts(EMPTY_AUDITOR_FILTERS);
    setApplied(EMPTY_AUDITOR_FILTERS);
    setPage(1);
  }, []);

  // El `window.confirm()` nativo bloqueaba el hilo, no era estilable y los
  // lectores de pantalla no lo anuncian como diálogo: se sustituye por el
  // `ConfirmDialog` accesible (foco atrapado, Escape, aria-modal).
  const handlePurge = useCallback(() => {
    if (!purgeBeforeLocal.trim()) {
      notify('Indica fecha y hora límite.', 'error');
      return;
    }
    setPurgeConfirmIso(new Date(purgeBeforeLocal).toISOString());
  }, [purgeBeforeLocal, notify]);

  const confirmPurge = useCallback(async () => {
    if (!purgeConfirmIso) return;
    await purgeMutation.mutateAsync(purgeConfirmIso).catch(() => undefined);
    setPurgeConfirmIso(null);
  }, [purgeConfirmIso, purgeMutation]);

  // Se muestra el `requestId` para que el usuario pueda darlo en soporte.
  const errMsg = isError ? describeApiError(error, 'No se pudieron cargar los registros.') : null;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Auditoría</h1>
      <p className={styles.subtitle}>
        Registros de trazabilidad del sistema. Filtra por nivel, acción, actor,
        correlación, resultado o rango de fechas.
      </p>

      {errMsg ? (
        <div className={styles.error} role="alert">
          {errMsg}
        </div>
      ) : null}

      <AuditorLogsFilters
        drafts={drafts}
        onChange={patchDrafts}
        onSearch={handleSearch}
        onReset={handleResetFilters}
      />

      {isRoot ? (
        <AuditorLogsPurge
          purgeBeforeLocal={purgeBeforeLocal}
          onPurgeChange={setPurgeBeforeLocal}
          onPurge={handlePurge}
          isPurging={purgeMutation.isPending}
        />
      ) : null}

      <AuditorLogsTable data={data} isPending={isPending} />

      <AuditorLogsPagination
        data={data}
        onPrev={() => setPage(p => Math.max(1, p - 1))}
        onNext={() => setPage(p => p + 1)}
      />

      <ConfirmDialog
        isOpen={purgeConfirmIso !== null}
        title="Purgar registros de auditoría"
        message="Se borrarán todos los logs anteriores a la fecha indicada. Esta acción no se puede deshacer."
        confirmText="Purgar"
        cancelText="Cancelar"
        type="danger"
        onConfirm={confirmPurge}
        onCancel={() => setPurgeConfirmIso(null)}
      />
    </div>
  );
}
