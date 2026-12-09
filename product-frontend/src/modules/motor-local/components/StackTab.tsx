'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isKitApiError, kitApi, motorLocalKeys } from '../api/kitApi';
import type { StackStatus } from '../api/kitTypes';
import type { StatusTone } from '../data/profileCatalog';
import {
  Banner,
  Button,
  Card,
  Spinner,
  StatusBadge,
} from './MotorLocalPrimitives';
import styles from '../styles/MotorLocal.module.css';

const stackStatusView = (
  status?: StackStatus,
): { tone: StatusTone; label: string } => {
  if (!status) return { tone: 'off', label: 'Consultando…' };
  if (!status.running) return { tone: 'off', label: 'Detenido' };
  const health = status.backendHealth;
  if (!health) return { tone: 'warning', label: 'Iniciando' };
  if (health.database === false || health.render?.ffmpeg === false) {
    return { tone: 'warning', label: 'Degradado' };
  }
  return { tone: 'ok', label: 'En marcha' };
};

export function StackTab() {
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: motorLocalKeys.status,
    queryFn: kitApi.status,
    refetchInterval: 8_000,
  });
  const status = statusQuery.data;

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: motorLocalKeys.status });
    void queryClient.invalidateQueries({ queryKey: motorLocalKeys.config });
  };

  const startMutation = useMutation({
    mutationFn: kitApi.startStack,
    onSuccess: invalidate,
  });
  const stopMutation = useMutation({
    mutationFn: kitApi.stopStack,
    onSuccess: invalidate,
  });
  const restartMutation = useMutation({
    mutationFn: kitApi.restartStack,
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: kitApi.updateImages,
    onSuccess: invalidate,
  });

  const busy =
    startMutation.isPending ||
    stopMutation.isPending ||
    restartMutation.isPending ||
    updateMutation.isPending;
  const stateView = stackStatusView(status);
  const health = status?.backendHealth ?? null;
  const lastError =
    [
      startMutation.error,
      stopMutation.error,
      restartMutation.error,
      updateMutation.error,
    ]
      .filter(isKitApiError)
      .at(-1) ?? null;

  return (
    <div className={styles.stack}>
      <Card
        title='Estado del stack'
        actions={
          <>
            <StatusBadge tone={stateView.tone} label={stateView.label} />
            {!status?.running ? (
              <Button
                onClick={() => startMutation.mutate()}
                loading={startMutation.isPending}
              >
                Iniciar Uxideoar
              </Button>
            ) : null}
          </>
        }
      >
        {statusQuery.isPending ? (
          <Spinner label='Consultando el estado del stack…' />
        ) : null}
        {lastError ? (
          <Banner tone='error' title='La operación no se completó'>
            {lastError.message}
          </Banner>
        ) : null}
        <ul className={styles.list}>
          {(status?.containers ?? []).map(container => (
            <li key={container.name} className={styles.listRow}>
              <code>{container.name}</code>
              <span>
                {container.state}
                {container.health ? ` (${container.health})` : ''}
              </span>
            </li>
          ))}
          {status && status.containers.length === 0 ? (
            <li className={styles.listRow}>No hay contenedores en marcha.</li>
          ) : null}
        </ul>
        <div className={styles.row}>
          <Button
            variant='secondary'
            onClick={() => stopMutation.mutate()}
            loading={stopMutation.isPending}
            disabled={!status?.running || busy}
          >
            Detener
          </Button>
          <Button
            variant='secondary'
            onClick={() => restartMutation.mutate()}
            loading={restartMutation.isPending}
            disabled={!status?.running || busy}
          >
            Reiniciar
          </Button>
          <Button
            variant='secondary'
            onClick={() => updateMutation.mutate()}
            loading={updateMutation.isPending}
            disabled={busy}
          >
            Actualizar imágenes
          </Button>
        </div>
        {updateMutation.isSuccess ? (
          <Banner tone='success'>
            Imágenes actualizadas: {updateMutation.data.timestamp}
          </Banner>
        ) : null}
      </Card>

      <Card title='Salud del motor'>
        <ul className={styles.list}>
          <HealthRow label='Base de datos' ok={health?.database} />
          <HealthRow label='FFmpeg' ok={health?.render?.ffmpeg} />
          <HealthRow label='FFprobe' ok={health?.render?.ffprobe} />
          <HealthRow label='Edge-TTS (voz)' ok={health?.render?.edgeTts} />
          {Object.entries(health?.sidecars ?? {}).map(([name, sidecar]) => (
            <HealthRow
              key={name}
              label={`Sidecar ${name}`}
              ok={
                sidecar.state === 'up'
                  ? true
                  : sidecar.state === 'down'
                    ? false
                    : undefined
              }
              off={sidecar.state === 'off'}
            />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function HealthRow({
  label,
  ok,
  off,
}: {
  label: string;
  ok?: boolean;
  off?: boolean;
}) {
  const tone: StatusTone = off
    ? 'off'
    : ok === undefined
      ? 'off'
      : ok
        ? 'ok'
        : 'error';
  const labelView =
    off || ok === undefined ? 'Apagado' : ok ? 'OK' : 'Sin respuesta';
  return (
    <li className={styles.listRow}>
      <span>{label}</span>
      <StatusBadge tone={tone} label={labelView} />
    </li>
  );
}
