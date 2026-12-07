'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { kitApi, queryKeys } from '@/common/api/query-keys';
import { isApiError } from '@/common/api/ApiError';
import {
  Banner,
  Button,
  Card,
  Spinner,
  StatusBadge,
  Switch,
} from '@/common/ui';
import { PROFILE_CATALOG, archNote } from './profile-catalog';
import styles from './ProfilesView.module.css';

/**
 * Perfiles y motores opcionales. Cada tarjeta muestra descripción, consumo
 * estimado y avisos de arquitectura. Guardar aplica PATCH /config y, si el
 * stack está activo, lo levanta con los perfiles nuevos.
 */
export function ProfilesView() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<readonly string[]>([]);

  const configQuery = useQuery({
    queryKey: queryKeys.config,
    queryFn: kitApi.config,
  });
  const doctorQuery = useQuery({
    queryKey: queryKeys.doctor,
    queryFn: kitApi.doctor,
  });

  useEffect(() => {
    if (configQuery.data) setSelected(configQuery.data.activeProfiles);
  }, [configQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      await kitApi.updateConfig({ activeProfiles: [...selected] });
      const status = await kitApi.status();
      if (status.running) await kitApi.startStack();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.config });
      void queryClient.invalidateQueries({ queryKey: queryKeys.status });
    },
  });

  const gpuAvailable =
    doctorQuery.data?.checks.some(
      check => check.id === 'gpu_nvidia' && check.status === 'ok',
    ) ?? false;
  const platform: 'linux' | 'other' =
    typeof navigator !== 'undefined' &&
    navigator.userAgent.toLowerCase().includes('linux')
      ? 'linux'
      : 'other';

  const toggle = (id: string, next: boolean): void => {
    setSelected(current =>
      next ? [...current, id] : current.filter(item => item !== id),
    );
  };

  return (
    <Card
      title='Perfiles y motores'
      actions={
        <Button
          onClick={() => saveMutation.mutate()}
          loading={saveMutation.isPending}
          disabled={
            configQuery.isPending ||
            JSON.stringify([...selected].sort()) ===
              JSON.stringify(
                [...(configQuery.data?.activeProfiles ?? [])].sort(),
              )
          }
        >
          Guardar y aplicar
        </Button>
      }
    >
      {configQuery.isPending && <Spinner label='Cargando perfiles…' />}
      {saveMutation.error && isApiError(saveMutation.error) && (
        <Banner tone='error'>{saveMutation.error.message}</Banner>
      )}
      {saveMutation.isSuccess && (
        <Banner tone='success'>
          Perfiles guardados. Se conectan automáticamente en el próximo inicio
          (o ahora mismo si el stack está activo).
        </Banner>
      )}
      <p>
        Cada perfil extra consume RAM y disco propios. Al activarlo, el Kit
        genera su token interno y lo conecta sin pasos manuales.
      </p>
      <div className={styles.grid}>
        {PROFILE_CATALOG.map(profile => {
          const note =
            profile.arch === 'linux-nvidia-amd64'
              ? archNote(profile, { gpuAvailable, platform })
              : archNote(profile, { gpuAvailable: false, platform });
          return (
            <div key={profile.id} className={styles.profileCard}>
              <Switch
                checked={selected.includes(profile.id)}
                onChange={next => toggle(profile.id, next)}
                label={profile.label}
                description={profile.description}
                disabled={
                  profile.arch === 'linux-nvidia-amd64' && !gpuAvailable
                }
                disabledReason='No disponible en este equipo (ver Diagnóstico).'
              />
              <div className={styles.meta}>
                <span className={styles.usage}>
                  ≈ {profile.ramGb} GB RAM
                  {profile.diskGb > 0 ? ` · ${profile.diskGb} GB disco` : ''}
                </span>
                {note.message && (
                  <StatusBadge tone={note.tone} label={note.message} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
