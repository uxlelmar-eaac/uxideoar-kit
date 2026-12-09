'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { kitApi, motorLocalKeys } from '../api/kitApi';
import {
  Banner,
  Button,
  Card,
  Input,
  StatusBadge,
} from './MotorLocalPrimitives';
import styles from '../styles/MotorLocal.module.css';

const TIER_LABELS: Record<string, string> = {
  basic: 'Básico (CPU ligero)',
  standard: 'Estándar (CPU + Motion/Manim)',
  pro: 'Pro (CPU alto + Voz/Avatares)',
  gpu: 'Estación GPU (NVIDIA + NVENC)',
};

export function CloudTab() {
  const qc = useQueryClient();
  const [showAdvancedUrl, setShowAdvancedUrl] = useState(false);
  const [cloudUrl, setCloudUrl] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [pendingPair, setPendingPair] = useState<{
    code: string;
    connectWebUrl: string;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cloudQuery = useQuery({
    queryKey: motorLocalKeys.cloudStatus,
    queryFn: kitApi.cloudStatus,
    refetchInterval: 10_000,
  });

  const doctorQuery = useQuery({
    queryKey: motorLocalKeys.doctor,
    queryFn: kitApi.doctor,
  });

  const startPair = useMutation({
    mutationFn: () =>
      kitApi.startCloudPairing({
        ...(cloudUrl.trim() ? { cloudApiUrl: cloudUrl.trim() } : {}),
        ...(deviceName.trim() ? { deviceName: deviceName.trim() } : {}),
      }),
    onSuccess: data => {
      setPendingPair({ code: data.code, connectWebUrl: data.connectWebUrl });
      setNotice(
        `Abrimos Uxideoar Web para autorizar el código ${data.code}. Después pulsa «Confirmar vinculación».`,
      );
      if (typeof window !== 'undefined') {
        window.open(data.connectWebUrl, '_blank', 'noopener,noreferrer');
      }
    },
  });

  const exchangePair = useMutation({
    mutationFn: () =>
      kitApi.exchangeCloudPairing({
        ...(cloudUrl.trim() ? { cloudApiUrl: cloudUrl.trim() } : {}),
        code: pendingPair?.code ?? '',
      }),
    onSuccess: res => {
      if (res.status === 'approved') {
        setPendingPair(null);
        setNotice('Kit vinculado correctamente con tu cuenta en Uxideoar Web.');
        void qc.invalidateQueries({ queryKey: motorLocalKeys.cloudStatus });
      } else {
        setNotice(
          'Aún pendiente de aprobación en la web. Autoriza esta computadora en tu cuenta e inténtalo de nuevo.',
        );
      }
    },
  });

  const verifySession = useMutation({
    mutationFn: kitApi.verifyCloudSession,
    onSuccess: res => {
      setNotice(
        res.active
          ? 'Sesión validada y políticas sincronizadas con la nube.'
          : `Sesión bloqueada por la nube (${res.reason ?? 'INACTIVE'}).`,
      );
      void qc.invalidateQueries({ queryKey: motorLocalKeys.cloudStatus });
    },
  });

  const syncCaps = useMutation({
    mutationFn: kitApi.syncCloudCapabilities,
    onSuccess: res => {
      setNotice(`Capacidades sincronizadas (tier: ${res.tier}).`);
      void qc.invalidateQueries({ queryKey: motorLocalKeys.cloudStatus });
    },
  });

  const updateImages = useMutation({
    mutationFn: kitApi.updateImages,
    onSuccess: () => {
      setNotice('Imágenes del motor de render actualizadas.');
      void qc.invalidateQueries({ queryKey: motorLocalKeys.cloudStatus });
    },
  });

  const unlink = useMutation({
    mutationFn: kitApi.unlinkCloud,
    onSuccess: () => {
      setPendingPair(null);
      setNotice('Kit desvinculado de la nube.');
      void qc.invalidateQueries({ queryKey: motorLocalKeys.cloudStatus });
    },
  });

  const status = cloudQuery.data;
  const hw = doctorQuery.data?.hardware;
  const webStudioUrl = `${(status?.cloudWebUrl || 'https://app.uxideoar.com').replace(/\/+$/, '')}/app`;

  return (
    <div className={styles.stack}>
      {notice ? <Banner tone='info'>{notice}</Banner> : null}
      {status?.blockReason ? (
        <Banner tone='error'>
          Motor bloqueado por la nube ({status.blockReason}).{' '}
          {status.blockReason === 'UPDATE_REQUIRED'
            ? `Actualiza tu Kit a la versión ${status.minKitVersion ?? 'más reciente'}.`
            : 'Vuelve a iniciar sesión en Uxideoar Web.'}
        </Banner>
      ) : null}
      {status?.updateAvailable ? (
        <Banner tone='warning'>
          Hay una nueva versión disponible del Kit (v{status.latestKitVersion}).{' '}
          {status.releaseUrl ? (
            <a
              href={status.releaseUrl}
              target='_blank'
              rel='noreferrer'
              className={styles.link}
            >
              Ver actualización
            </a>
          ) : null}
        </Banner>
      ) : null}
      {startPair.error ? (
        <Banner tone='error'>{(startPair.error as Error).message}</Banner>
      ) : null}
      {exchangePair.error ? (
        <Banner tone='error'>{(exchangePair.error as Error).message}</Banner>
      ) : null}

      <Card title='Conexión con Uxideoar Web'>
        <div className={styles.stack}>
          <p className={styles.muted}>
            Vincula este motor con tu cuenta en{' '}
            <strong>{status?.cloudWebUrl || 'https://app.uxideoar.com'}</strong>{' '}
            para sincronizar capacidades o recibir renders desde la nube.
          </p>
          <div className={styles.row}>
            <StatusBadge
              tone={status?.linked ? 'ok' : 'warning'}
              label={status?.linked ? 'Vinculado' : 'Sin vincular'}
            />
            <StatusBadge
              tone={status?.sessionActive ? 'ok' : 'warning'}
              label={
                status?.sessionActive ? 'Sesión activa' : 'Pendiente de validar'
              }
            />
            <StatusBadge
              tone={status?.connected ? 'ok' : 'off'}
              label={status?.connected ? 'SSE en línea' : 'SSE inactivo'}
            />
          </div>

          {status?.linked ? (
            <>
              <div className={styles.metaBox}>
                <div>
                  <strong>Cuenta:</strong> {status.userEmail ?? 'Verificada'}
                </div>
                <div>
                  <strong>API nube:</strong> {status.cloudApiUrl}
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
                <a
                  href={webStudioUrl}
                  target='_blank'
                  rel='noreferrer'
                  className={`${styles.btn} ${styles.btnPrimary}`}
                >
                  Abrir Estudio en la Web
                </a>
                <Button
                  variant='secondary'
                  onClick={() => verifySession.mutate()}
                  loading={verifySession.isPending}
                >
                  Validar sesión
                </Button>
                <Button
                  variant='secondary'
                  onClick={() => syncCaps.mutate()}
                  loading={syncCaps.isPending}
                >
                  Sincronizar hardware
                </Button>
                <Button
                  variant='secondary'
                  onClick={() => updateImages.mutate()}
                  loading={updateImages.isPending}
                >
                  Actualizar motor
                </Button>
                <Button
                  variant='danger'
                  onClick={() => unlink.mutate()}
                  loading={unlink.isPending}
                >
                  Desvincular
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.stack}>
              <Input
                label='Nombre de este equipo (opcional)'
                value={deviceName}
                onChange={e => setDeviceName(e.target.value)}
                placeholder='Mi estación de video'
              />

              {showAdvancedUrl ? (
                <Input
                  label='URL de la API en la nube (avanzado)'
                  value={cloudUrl}
                  onChange={e => setCloudUrl(e.target.value)}
                  placeholder={
                    status?.cloudApiUrl || 'https://api.uxideoar.com'
                  }
                />
              ) : null}

              {pendingPair ? (
                <div className={styles.stack}>
                  <div>
                    <div className={styles.codeBox}>{pendingPair.code}</div>
                  </div>
                  <div className={styles.row}>
                    <a
                      href={pendingPair.connectWebUrl}
                      target='_blank'
                      rel='noreferrer'
                      className={`${styles.btn} ${styles.btnSecondary}`}
                    >
                      Abrir página de autorización
                    </a>
                    <Button
                      variant='primary'
                      onClick={() => exchangePair.mutate()}
                      loading={exchangePair.isPending}
                    >
                      Confirmar vinculación
                    </Button>
                    <Button
                      variant='secondary'
                      onClick={() => setPendingPair(null)}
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
                    loading={startPair.isPending}
                  >
                    Conectar con Uxideoar Web (1-Click)
                  </Button>
                  <Button
                    variant='secondary'
                    onClick={() => setShowAdvancedUrl(v => !v)}
                  >
                    {showAdvancedUrl
                      ? 'Ocultar URL avanzada'
                      : 'Cambiar servidor'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {status?.donationUrl ? (
            <p className={styles.muted}>
              Uxideoar es gratuito. Si te ahorra tiempo y dinero, puedes{' '}
              <a
                href={status.donationUrl}
                target='_blank'
                rel='noreferrer'
                className={styles.link}
              >
                apoyar el proyecto con una donación
              </a>
              .
            </p>
          ) : null}
        </div>
      </Card>

      {hw ? (
        <Card title='Perfil de hardware detectado'>
          <div className={styles.stack}>
            <p className={styles.muted}>{hw.summary}</p>
            <div className={styles.metaBox}>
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
