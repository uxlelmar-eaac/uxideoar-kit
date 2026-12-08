'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productAppUrl } from '@/common/api/product-app-url';
import { kitApi, queryKeys } from '@/common/api/query-keys';
import { isApiError } from '@/common/api/ApiError';
import { Banner, Button, Card, Spinner, StatusBadge } from '@/common/ui';
import { stackStatusView } from './stack-status-view';
import styles from './DashboardView.module.css';

/**
 * Configuración local · Stack: estado, iniciar/detener y salud.
 * Con el stack activo, la entrada del usuario es la app del producto (`/app`).
 */
export function DashboardView() {
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: queryKeys.status,
    queryFn: kitApi.status,
    refetchInterval: 8_000,
  });
  const status = statusQuery.data;
  const appUrl = productAppUrl(status?.uiUrl);

  useEffect(() => {
    if (!status?.running || typeof window === 'undefined') return;
    // Si el usuario llega al home de config con el stack ya arriba, mándalo a la app.
    const params = new URLSearchParams(window.location.search);
    if (params.get('stay') === '1') return;
    window.location.replace(appUrl);
  }, [status?.running, appUrl]);

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.status });
    void queryClient.invalidateQueries({ queryKey: queryKeys.config });
  };

  const startMutation = useMutation({
    mutationFn: kitApi.startStack,
    onSuccess: result => {
      invalidate();
      const target = productAppUrl(result.uiUrl ?? status?.uiUrl);
      if (typeof window !== 'undefined') window.location.assign(target);
    },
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
      .filter(isApiError)
      .at(-1) ?? null;

  return (
    <>
      <Card
        title='Estado del stack'
        actions={
          <>
            <StatusBadge tone={stateView.tone} label={stateView.label} />
            {status?.running ? (
              <a href={appUrl} className={styles.openLink}>
                <Button>Abrir Uxideoar</Button>
              </a>
            ) : (
              <Button
                onClick={() => startMutation.mutate()}
                loading={startMutation.isPending}
              >
                Iniciar Uxideoar
              </Button>
            )}
          </>
        }
      >
        {statusQuery.isPending && (
          <Spinner label='Consultando el estado del stack…' />
        )}
        {lastError && (
          <Banner tone='error' title='La operación no se completó'>
            {lastError.message}
          </Banner>
        )}
        <ul className={styles.containerList}>
          {(status?.containers ?? []).map(container => (
            <li key={container.name} className={styles.containerRow}>
              <code>{container.name}</code>
              <span>
                {container.state}
                {container.health ? ` (${container.health})` : ''}
              </span>
            </li>
          ))}
          {status && status.containers.length === 0 && (
            <li className={styles.containerRow}>
              No hay contenedores en marcha.
            </li>
          )}
        </ul>
        <div className={styles.controls}>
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
        {updateMutation.isSuccess && (
          <Banner tone='success'>
            Imágenes actualizadas: {updateMutation.data.timestamp}
          </Banner>
        )}
      </Card>

      <Card title='Salud del motor'>
        <ul className={styles.healthList}>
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
        {status && !status.running && (
          <p>
            Inicia el stack para usar Uxideoar. Esta pantalla es solo la
            configuración local del Kit.
          </p>
        )}
      </Card>
    </>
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
  const tone = off ? 'off' : ok === undefined ? 'off' : ok ? 'ok' : 'error';
  const labelView =
    off || ok === undefined ? 'Apagado' : ok ? 'OK' : 'Sin respuesta';
  return (
    <li className={styles.healthRow}>
      <span>{label}</span>
      <StatusBadge tone={tone} label={labelView} />
    </li>
  );
}
