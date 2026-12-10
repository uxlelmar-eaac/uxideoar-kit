'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isKitApiError, kitApi, motorLocalKeys } from '../api/kitApi';
import type { ShortcutType } from '../api/kitTypes';
import {
  Banner,
  Button,
  Card,
  Input,
  Modal,
  Spinner,
  Switch,
} from './MotorLocalPrimitives';
import styles from '../styles/MotorLocal.module.css';

export function SettingsTab() {
  const queryClient = useQueryClient();
  const configQuery = useQuery({
    queryKey: motorLocalKeys.config,
    queryFn: kitApi.config,
  });
  const shortcutsQuery = useQuery({
    queryKey: motorLocalKeys.shortcuts,
    queryFn: kitApi.shortcutsStatus,
  });
  const [uiPort, setUiPort] = useState('');
  const [lanMode, setLanMode] = useState(false);
  const [selectedShortcuts, setSelectedShortcuts] = useState<ShortcutType[]>(
    [],
  );
  const [shortcutWarnings, setShortcutWarnings] = useState<readonly string[]>(
    [],
  );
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

  useEffect(() => {
    if (!shortcutsQuery.data) return;
    setSelectedShortcuts(
      shortcutsQuery.data.options
        .filter(option => option.installed)
        .map(option => option.type),
    );
  }, [shortcutsQuery.data]);

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: motorLocalKeys.config });
    void queryClient.invalidateQueries({ queryKey: motorLocalKeys.status });
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      kitApi.updateConfig({
        uiPort: Number(uiPort),
        bindHost: lanMode ? '0.0.0.0' : '127.0.0.1',
      }),
    onSuccess: invalidate,
  });
  const shortcutsMutation = useMutation({
    mutationFn: () => kitApi.updateShortcuts(selectedShortcuts),
    onSuccess: result => {
      setShortcutWarnings(result.warnings);
      void queryClient.invalidateQueries({
        queryKey: motorLocalKeys.shortcuts,
      });
    },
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

  const saveError = isKitApiError(saveMutation.error)
    ? saveMutation.error
    : null;
  const portInvalid =
    uiPort !== '' &&
    (!/^\d+$/.test(uiPort) || Number(uiPort) < 1024 || Number(uiPort) > 65535);

  return (
    <div className={styles.stack}>
      <Card title='Configuración'>
        {configQuery.isPending ? (
          <Spinner label='Cargando configuración…' />
        ) : null}
        {saveError ? <Banner tone='error'>{saveError.message}</Banner> : null}
        {saveMutation.isSuccess ? (
          <Banner tone='success'>
            Configuración guardada. Reinicia el servicio del Kit para aplicar el
            nuevo puerto.
          </Banner>
        ) : null}
        <div className={styles.row}>
          <Input
            label='Puerto local de Uxideoar'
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
        />
        {lanMode ? (
          <Banner tone='warning' title='Exposición a la red local'>
            Cualquier dispositivo de tu red podrá abrir Uxideoar. Hazlo solo en
            redes de confianza.
          </Banner>
        ) : null}
        <div className={styles.row}>
          <span className={styles.muted}>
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

      <Card title='Accesos directos'>
        <p className={styles.muted}>
          Abre Uxideoar sin abrir una terminal, desde el menú de aplicaciones,
          el escritorio o la barra de tareas.
        </p>
        {shortcutsQuery.isPending ? (
          <Spinner label='Comprobando accesos directos…' />
        ) : null}
        {isKitApiError(shortcutsMutation.error) ? (
          <Banner tone='error'>{shortcutsMutation.error.message}</Banner>
        ) : null}
        {shortcutsMutation.isSuccess ? (
          <Banner tone='success'>Accesos directos actualizados.</Banner>
        ) : null}
        {shortcutWarnings.map(warn => (
          <Banner key={warn} tone='warning'>
            {warn}
          </Banner>
        ))}
        {shortcutsQuery.data?.options.map(option => {
          const checked = selectedShortcuts.includes(option.type);
          return (
            <Switch
              key={option.type}
              checked={checked}
              disabled={!option.supported}
              disabledReason={option.note}
              label={option.label}
              description={option.note || option.path}
              onChange={next => {
                setSelectedShortcuts(prev =>
                  next
                    ? prev.includes(option.type)
                      ? prev
                      : [...prev, option.type]
                    : prev.filter(item => item !== option.type),
                );
              }}
            />
          );
        })}
        <div className={styles.row}>
          <Button
            onClick={() => shortcutsMutation.mutate()}
            loading={shortcutsMutation.isPending}
            disabled={shortcutsQuery.isPending || !shortcutsQuery.data}
          >
            Guardar accesos directos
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
            <p className={styles.muted}>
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
            <p className={styles.muted}>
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
        <p className={styles.muted}>
          Se borrarán usuarios, proyectos, assets, avatares, audios, videos y
          agentes de IA. <strong>No se puede deshacer.</strong>
        </p>
        <Switch
          checked={keepRoot}
          onChange={setKeepRoot}
          label='Conservar el usuario ROOT'
          description='Si lo conservas, sigues entrando con la misma configuración inicial.'
        />
        {resetMutation.isPending ? (
          <Banner tone='info'>Limpiando y reiniciando el stack…</Banner>
        ) : null}
        {isKitApiError(resetMutation.error) ? (
          <Banner tone='error'>{resetMutation.error.message}</Banner>
        ) : null}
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
        <p className={styles.muted}>
          Se detendrán y eliminarán los contenedores del Kit. Puedes volver a
          arrancar con <code>uxideoar-kit open</code> cuando quieras.
        </p>
        <Switch
          checked={purgeData}
          onChange={setPurgeData}
          label='Borrar también los datos'
          description='Elimina los volúmenes de datos y la carpeta del Kit (incluidos los RESPALDOS y el .env).'
        />
        <Switch
          checked={purgeImages}
          onChange={setPurgeImages}
          label='Borrar también las imágenes Docker'
          description='Libera varios GB; se vuelven a descargar si reinstalas.'
        />
        {uninstallMutation.isPending ? (
          <Banner tone='info'>Desinstalando…</Banner>
        ) : null}
        {isKitApiError(uninstallMutation.error) ? (
          <Banner tone='error'>{uninstallMutation.error.message}</Banner>
        ) : null}
      </Modal>
    </div>
  );
}
