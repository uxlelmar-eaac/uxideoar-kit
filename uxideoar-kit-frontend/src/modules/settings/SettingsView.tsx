'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { kitApi, queryKeys } from '@/common/api/query-keys';
import { isApiError } from '@/common/api/ApiError';
import {
  Banner,
  Button,
  Card,
  Input,
  Modal,
  Spinner,
  Switch,
} from '@/common/ui';
import styles from './SettingsView.module.css';

/**
 * Configuración y Mantenimiento: puerto de la UI, modo de red (loopback vs
 * LAN con advertencia), ruta de datos, y la zona peligrosa (reset-data y
 * desinstalación con frase de confirmación).
 */
export function SettingsView() {
  const queryClient = useQueryClient();
  const configQuery = useQuery({
    queryKey: queryKeys.config,
    queryFn: kitApi.config,
  });
  const [uiPort, setUiPort] = useState('');
  const [lanMode, setLanMode] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [keepRoot, setKeepRoot] = useState(true);
  const [uninstallOpen, setUninstallOpen] = useState(false);
  const [purgeData, setPurgeData] = useState(false);
  const [purgeImages, setPurgeImages] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!configQuery.data) return;
    setUiPort(String(configQuery.data.uiPort));
    setLanMode(configQuery.data.bindHost === '0.0.0.0');
  }, [configQuery.data]);

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.config });
    void queryClient.invalidateQueries({ queryKey: queryKeys.status });
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      kitApi.updateConfig({
        uiPort: Number(uiPort),
        bindHost: lanMode ? '0.0.0.0' : '127.0.0.1',
      }),
    onSuccess: invalidate,
  });
  const resetMutation = useMutation({
    mutationFn: () => kitApi.resetData(keepRoot),
    onSuccess: () => {
      setResetOpen(false);
      invalidate();
    },
  });
  const uninstallMutation = useMutation({
    mutationFn: () => kitApi.uninstall(purgeData, purgeImages),
    onSuccess: () => {
      setUninstallOpen(false);
      invalidate();
    },
  });

  const saveError = isApiError(saveMutation.error) ? saveMutation.error : null;
  const portInvalid =
    uiPort !== '' &&
    (!/^\d+$/.test(uiPort) || Number(uiPort) < 1024 || Number(uiPort) > 65535);

  return (
    <>
      <Card title='Configuración'>
        {configQuery.isPending && <Spinner label='Cargando configuración…' />}
        {saveError && <Banner tone='error'>{saveError.message}</Banner>}
        {saveMutation.isSuccess && (
          <Banner tone='success'>
            Configuración guardada. Reinicia el stack para que el nuevo puerto
            quede aplicado.
          </Banner>
        )}
        <div className={styles.row}>
          <Input
            label='Puerto de la UI de Uxideoar'
            value={uiPort}
            inputMode='numeric'
            onChange={event => setUiPort(event.target.value)}
            hint='1024-65535. Predeterminado: 3080.'
            error={portInvalid ? 'Puerto inválido (1024-65535).' : undefined}
          />
          <Button
            onClick={() => saveMutation.mutate()}
            loading={saveMutation.isPending}
            disabled={portInvalid || uiPort === ''}
          >
            Guardar cambios
          </Button>
        </div>
        <Switch
          checked={lanMode}
          onChange={setLanMode}
          label='Abrir en la red local (LAN)'
          description='Predeterminado: solo este equipo (127.0.0.1), que es lo seguro.'
          disabledReason='Expone el producto a tu red Wi-Fi/cable; hazlo solo si confías en ella.'
        />
        {lanMode && (
          <Banner tone='warning' title='Exposición a la red local'>
            Cualquier dispositivo de tu red podrá abrir Uxideoar. El producto
            pide usuario y contraseña, pero deja de estar aislado.
          </Banner>
        )}
        <div className={styles.row}>
          <span className={styles.kitHome}>
            Carpeta de datos del Kit:{' '}
            <code>{configQuery.data?.kitHome ?? '…'}</code>
          </span>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => {
              void navigator.clipboard.writeText(
                configQuery.data?.kitHome ?? '',
              );
              setCopied(true);
            }}
          >
            {copied ? '¡Copiada!' : 'Copiar ruta'}
          </Button>
        </div>
      </Card>

      <Card title='Zona peligrosa'>
        <Banner tone='warning'>
          Estas acciones afectan a tus datos. Lee con calma antes de confirmar.
        </Banner>
        <div className={styles.dangerRow}>
          <div>
            <strong>Limpiar datos de producto</strong>
            <p>
              Borra usuarios, proyectos, assets y renders. Conserva las
              migraciones, los estilos de subtítulos de sistema y (si eliges) el
              usuario ROOT.
            </p>
          </div>
          <Button variant='danger' onClick={() => setResetOpen(true)}>
            Limpiar datos (reset-data)
          </Button>
        </div>
        <div className={styles.dangerRow}>
          <div>
            <strong>Desinstalar Kit</strong>
            <p>
              Detiene y elimina los contenedores. Opcionalmente borra también
              los datos (volúmenes + carpeta del Kit) y las imágenes Docker.
            </p>
          </div>
          <Button variant='danger' onClick={() => setUninstallOpen(true)}>
            Desinstalar
          </Button>
        </div>
      </Card>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title='¿Limpiar TODOS los datos de producto?'
        confirmLabel='Borrar datos'
        confirmPhrase='BORRAR DATOS'
        loading={resetMutation.isPending}
        onConfirm={() => resetMutation.mutate()}
      >
        <p>
          Se borrarán usuarios, proyectos, assets, avatares, audios, videos y
          agentes de IA. <strong>No se puede deshacer.</strong> Los estilos de
          subtítulos de sistema y las migraciones de la base de datos se
          conservan.
        </p>
        <Switch
          checked={keepRoot}
          onChange={setKeepRoot}
          label='Conservar el usuario ROOT'
          description='Si lo conservas, sigues entrando con la misma contraseña inicial.'
        />
        {resetMutation.isPending && (
          <Banner tone='info'>Limpiando y reiniciando el stack…</Banner>
        )}
        {isApiError(resetMutation.error) && (
          <Banner tone='error'>{resetMutation.error.message}</Banner>
        )}
        {resetMutation.isSuccess && (
          <Banner tone='success'>
            Datos borrados: {resetMutation.data.resetAt}
          </Banner>
        )}
      </Modal>

      <Modal
        open={uninstallOpen}
        onClose={() => setUninstallOpen(false)}
        title='¿Desinstalar Uxideoar Kit?'
        confirmLabel='Desinstalar'
        confirmPhrase='DESINSTALAR'
        loading={uninstallMutation.isPending}
        onConfirm={() => uninstallMutation.mutate()}
      >
        <p>
          Se detendrán y eliminarán los contenedores del Kit. Después de esto,
          cierra esta pestaña; puedes volver a arrancar con
          <code> uxideoar-kit panel</code> cuando quieras.
        </p>
        <Switch
          checked={purgeData}
          onChange={setPurgeData}
          label='Borrar también los datos'
          description='Elimina los volúmenes de datos y la carpeta del Kit (incluidos los RESPALDOS y el .env con tus llaves de IA).'
        />
        <Switch
          checked={purgeImages}
          onChange={setPurgeImages}
          label='Borrar también las imágenes Docker'
          description='Libera varios GB; se vuelven a descargar si reinstalas.'
        />
        {uninstallMutation.isPending && (
          <Banner tone='info'>Desinstalando…</Banner>
        )}
        {isApiError(uninstallMutation.error) && (
          <Banner tone='error'>{uninstallMutation.error.message}</Banner>
        )}
        {uninstallMutation.isSuccess && (
          <Banner tone='success'>
            Desinstalado ({uninstallMutation.data.uninstalledAt}).
          </Banner>
        )}
      </Modal>
    </>
  );
}
