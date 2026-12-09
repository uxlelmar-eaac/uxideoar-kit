'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { kitApi, queryKeys } from '@/common/api/query-keys';
import { isApiError } from '@/common/api/ApiError';
import type { BackupSummary } from '@/common/api/kit-types';
import { Banner, Button, Card, Checkbox, Modal, Spinner } from '@/common/ui';
import styles from './BackupsView.module.css';

const humanBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
};

/**
 * Respaldos: crear (con/sin renders), listar con estado SHA-256 y restaurar
 * tras un modal que explica que REEMPLAZA los datos actuales.
 */
export function BackupsView() {
  const queryClient = useQueryClient();
  const [includeRenders, setIncludeRenders] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupSummary | null>(
    null,
  );
  const [createdId, setCreatedId] = useState<string | null>(null);

  const backupsQuery = useQuery({
    queryKey: queryKeys.backups,
    queryFn: kitApi.backups,
  });

  const createMutation = useMutation({
    mutationFn: () => kitApi.createBackup(includeRenders),
    onSuccess: summary => {
      setCreatedId(summary.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.backups });
    },
  });
  const restoreMutation = useMutation({
    mutationFn: (id: string) => kitApi.restoreBackup(id),
    onSuccess: () => {
      setRestoreTarget(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.backups });
      void queryClient.invalidateQueries({ queryKey: queryKeys.status });
    },
  });

  const restoreError = isApiError(restoreMutation.error)
    ? restoreMutation.error
    : null;
  const createError = isApiError(createMutation.error)
    ? createMutation.error
    : null;

  return (
    <>
      <Card
        title='Respaldos'
        actions={
          <Button
            onClick={() => createMutation.mutate()}
            loading={createMutation.isPending}
          >
            Crear respaldo ahora
          </Button>
        }
      >
        <Checkbox
          label='Incluir videos renderizados (puede tardar bastante y ocupar mucho)'
          checked={includeRenders}
          onChange={event => setIncludeRenders(event.target.checked)}
        />
        <Banner tone='info' title='Qué incluye un respaldo'>
          Base de datos completa y tus archivos (biblioteca, studio, avatares y
          agentes). El archivo <code>.env</code> —con tus llaves de IA—{' '}
          <strong>no</strong> se incluye por seguridad: guárdalo aparte.
        </Banner>
        {createMutation.isPending && (
          <Banner tone='info'>
            Creando respaldo… puede tardar varios minutos.
          </Banner>
        )}
        {createError && <Banner tone='error'>{createError.message}</Banner>}
        {createdId && (
          <Banner tone='success'>
            Respaldo {createdId} creado y verificado.
          </Banner>
        )}
      </Card>

      <Card title='Respaldos guardados'>
        {backupsQuery.isPending && <Spinner label='Buscando respaldos…' />}
        {backupsQuery.data && backupsQuery.data.backups.length === 0 && (
          <p>Todavía no hay respaldos.</p>
        )}
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope='col'>Respaldo</th>
              <th scope='col'>Tamaño</th>
              <th scope='col'>SHA-256</th>
              <th scope='col'>Acción</th>
            </tr>
          </thead>
          <tbody>
            {(backupsQuery.data?.backups ?? []).map(backup => (
              <tr key={backup.id}>
                <td>
                  <code>{backup.id}</code>
                </td>
                <td>{humanBytes(backup.sizeBytes)}</td>
                <td>
                  {backup.hasChecksums ? 'Verificado' : 'Sin verificación'}
                </td>
                <td>
                  <Button
                    variant='secondary'
                    size='sm'
                    onClick={() => setRestoreTarget(backup)}
                  >
                    Restaurar
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal
        open={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        title={`¿Restaurar el respaldo ${restoreTarget?.id ?? ''}?`}
        confirmLabel='Sí, restaurar'
        cancelLabel='Cancelar'
        loading={restoreMutation.isPending}
        onConfirm={() =>
          restoreTarget && restoreMutation.mutate(restoreTarget.id)
        }
      >
        <Banner tone='warning' title='Esto reemplaza tus datos actuales'>
          La base de datos y los archivos actuales se sustituyen por el
          contenido del respaldo. La app se detiene, restaura y vuelve a
          arrancar.
        </Banner>
        {restoreError && <Banner tone='error'>{restoreError.message}</Banner>}
      </Modal>
    </>
  );
}
