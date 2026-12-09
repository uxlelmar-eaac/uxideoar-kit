'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isKitApiError, kitApi, motorLocalKeys } from '../api/kitApi';
import type { BackupSummary } from '../api/kitTypes';
import {
  Banner,
  Button,
  Card,
  Checkbox,
  Modal,
  Spinner,
} from './MotorLocalPrimitives';
import styles from '../styles/MotorLocal.module.css';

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

export function BackupsTab() {
  const queryClient = useQueryClient();
  const [includeRenders, setIncludeRenders] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupSummary | null>(
    null,
  );
  const [createdId, setCreatedId] = useState<string | null>(null);

  const backupsQuery = useQuery({
    queryKey: motorLocalKeys.backups,
    queryFn: kitApi.backups,
  });

  const createMutation = useMutation({
    mutationFn: () => kitApi.createBackup(includeRenders),
    onSuccess: summary => {
      setCreatedId(summary.id);
      void queryClient.invalidateQueries({ queryKey: motorLocalKeys.backups });
    },
  });
  const restoreMutation = useMutation({
    mutationFn: (id: string) => kitApi.restoreBackup(id),
    onSuccess: () => {
      setRestoreTarget(null);
      void queryClient.invalidateQueries({ queryKey: motorLocalKeys.backups });
      void queryClient.invalidateQueries({ queryKey: motorLocalKeys.status });
    },
  });

  const restoreError = isKitApiError(restoreMutation.error)
    ? restoreMutation.error
    : null;
  const createError = isKitApiError(createMutation.error)
    ? createMutation.error
    : null;

  return (
    <div className={styles.stack}>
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
        {createMutation.isPending ? (
          <Banner tone='info'>
            Creando respaldo… puede tardar varios minutos.
          </Banner>
        ) : null}
        {createError ? <Banner tone='error'>{createError.message}</Banner> : null}
        {createdId ? (
          <Banner tone='success'>
            Respaldo {createdId} creado y verificado.
          </Banner>
        ) : null}
      </Card>

      <Card title='Respaldos guardados'>
        {backupsQuery.isPending ? (
          <Spinner label='Buscando respaldos…' />
        ) : null}
        {backupsQuery.data && backupsQuery.data.backups.length === 0 ? (
          <p className={styles.muted}>Todavía no hay respaldos.</p>
        ) : null}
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
          La base de datos y los archivos actuales se sustituyen por el respaldo
          seleccionado. El stack se reiniciará automáticamente al terminar.
        </Banner>
        {restoreError ? (
          <Banner tone='error'>{restoreError.message}</Banner>
        ) : null}
      </Modal>
    </div>
  );
}
