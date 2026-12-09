'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { kitApi } from '@/common/api/query-keys';
import { Badge, Banner, Button, Card, Input } from '@/common/ui';
import styles from './CloudView.module.css';

const TIER_LABELS: Record<string, string> = {
  basic: 'Básico (CPU ligero)',
  standard: 'Estándar (CPU + Motion/Manim)',
  pro: 'Pro (CPU alto + Voz/Avatares)',
  gpu: 'Estación GPU (NVIDIA + NVENC)',
};

export function CloudView() {
  const qc = useQueryClient();
  const [cloudUrl, setCloudUrl] = useState('https://api.uxideoar.com');
  const [deviceName, setDeviceName] = useState('');
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cloudQuery = useQuery({
    queryKey: ['kit', 'cloud-status'],
    queryFn: () => kitApi.cloudStatus(),
    refetchInterval: 10_000,
  });

  const doctorQuery = useQuery({
    queryKey: ['kit', 'doctor'],
    queryFn: () => kitApi.doctor(),
  });

  const startPair = useMutation({
    mutationFn: () =>
      kitApi.startCloudPairing({
        cloudApiUrl: cloudUrl,
        ...(deviceName.trim() ? { deviceName: deviceName.trim() } : {}),
      }),
    onSuccess: (data) => {
      setPendingCode(data.code);
      setNotice(
        `Ingresa el código ${data.code} en tu cuenta web de Uxideoar y luego pulsa «Confirmar vinculación».`,
      );
    },
  });

  const exchangePair = useMutation({
    mutationFn: () =>
      kitApi.exchangeCloudPairing({
        cloudApiUrl: cloudUrl,
        code: pendingCode ?? '',
      }),
    onSuccess: (res) => {
      if (res.status === 'approved') {
        setPendingCode(null);
        setNotice('Kit vinculado correctamente con tu cuenta en la nube.');
        void qc.invalidateQueries({ queryKey: ['kit', 'cloud-status'] });
      } else {
        setNotice(
          'Aún pendiente de aprobación en la web. Aprueba el código en tu cuenta e inténtalo de nuevo.',
        );
      }
    },
  });

  const syncCaps = useMutation({
    mutationFn: () => kitApi.syncCloudCapabilities(),
    onSuccess: (res) => {
      setNotice(`Capacidades sincronizadas (tier: ${res.tier}).`);
      void qc.invalidateQueries({ queryKey: ['kit', 'cloud-status'] });
    },
  });

  const unlink = useMutation({
    mutationFn: () => kitApi.unlinkCloud(),
    onSuccess: () => {
      setPendingCode(null);
      setNotice('Kit desvinculado de la nube.');
      void qc.invalidateQueries({ queryKey: ['kit', 'cloud-status'] });
    },
  });

  const status = cloudQuery.data;
  const hw = doctorQuery.data?.hardware;

  return (
    <div className={styles.stack}>
      {notice ? <Banner tone='info'>{notice}</Banner> : null}
      {startPair.error ? (
        <Banner tone='error'>{(startPair.error as Error).message}</Banner>
      ) : null}
      {exchangePair.error ? (
        <Banner tone='error'>{(exchangePair.error as Error).message}</Banner>
      ) : null}

      <Card title='Conexión con Uxideoar en la nube'>
        <div className={styles.stack}>
          <p>
            La nube administra proyectos y guiones; esta computadora renderiza
            los videos usando su propio hardware.
          </p>
          <div className={styles.row}>
            <Badge
              tone={status?.linked ? 'ok' : 'warning'}
              label={status?.linked ? 'Vinculado' : 'Sin vincular'}
            />
            <Badge
              tone={status?.connected ? 'ok' : 'neutral'}
              label={status?.connected ? 'SSE en línea' : 'SSE inactivo'}
            />
            <Badge
              tone='neutral'
              label={`Modo: ${status?.kitMode ?? 'cloud-agent'}`}
            />
          </div>

          {status?.linked ? (
            <>
              <div className={styles.meta}>
                <div>
                  <strong>API nube:</strong> {status.cloudApiUrl}
                </div>
                <div>
                  <strong>ID dispositivo:</strong> {status.deviceId ?? '—'}
                </div>
                <div>
                  <strong>Carpeta de salida (.mp4):</strong> {status.outputDir}
                </div>
                <div>
                  <strong>Última sincronización:</strong>{' '}
                  {status.lastSyncAt
                    ? new Date(status.lastSyncAt).toLocaleString()
                    : '—'}
                </div>
              </div>
              <div className={styles.row}>
                <Button
                  variant='primary'
                  onClick={() => syncCaps.mutate()}
                  disabled={syncCaps.isPending}
                >
                  Sincronizar capacidades
                </Button>
                <Button
                  variant='danger'
                  onClick={() => unlink.mutate()}
                  disabled={unlink.isPending}
                >
                  Desvincular equipo
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.stack}>
              <Input
                label='URL de la API en la nube'
                value={cloudUrl}
                onChange={(e) => setCloudUrl(e.target.value)}
                placeholder='https://api.uxideoar.com'
              />
              <Input
                label='Nombre de este equipo (opcional)'
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder='Mi estación de video'
              />

              {pendingCode ? (
                <div className={styles.stack}>
                  <div>
                    <div className={styles.codeBox}>{pendingCode}</div>
                  </div>
                  <div className={styles.row}>
                    <Button
                      variant='primary'
                      onClick={() => exchangePair.mutate()}
                      disabled={exchangePair.isPending}
                    >
                      Confirmar vinculación
                    </Button>
                    <Button
                      variant='secondary'
                      onClick={() => setPendingCode(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className={styles.row}>
                  <Button
                    variant='primary'
                    onClick={() => startPair.mutate()}
                    disabled={startPair.isPending || !cloudUrl.trim()}
                  >
                    Generar código de vinculación
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {hw ? (
        <Card title='Perfil de hardware detectado'>
          <div className={styles.stack}>
            <p>{hw.summary}</p>
            <div className={styles.meta}>
              <div>
                <strong>Nivel:</strong> {TIER_LABELS[hw.tier] ?? hw.tier}
              </div>
              <div>
                <strong>CPU / RAM:</strong> {hw.cpuCores} núcleos · {hw.ramGb}{' '}
                GB RAM
              </div>
              <div>
                <strong>Disco libre:</strong> {hw.diskFreeGb} GB
              </div>
              <div>
                <strong>Encoder recomendado:</strong> {hw.ffmpegEncoder} (
                {hw.ffmpegPreset})
              </div>
              <div>
                <strong>Perfiles sugeridos:</strong>{' '}
                {hw.recommendedProfiles.join(', ')}
              </div>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
