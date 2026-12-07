import type { StatusTone } from '@/common/ui';

/**
 * Catálogo de perfiles para la UI (espejo en español del catálogo del backend).
 * Los ids y las restricciones de arquitectura son los mismos que aplica la API
 * al sincronizar el .env.
 */

export interface ProfileUiInfo {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly ramGb: number;
  readonly diskGb: number;
  readonly arch: 'any' | 'amd64' | 'linux-nvidia-amd64';
}

export const PROFILE_CATALOG: readonly ProfileUiInfo[] = [
  {
    id: 'worker',
    label: 'Worker de render dedicado',
    description:
      'Segundo contenedor que renderiza en paralelo mientras la API solo encola.',
    ramGb: 2,
    diskGb: 0,
    arch: 'any',
  },
  {
    id: 'voz',
    label: 'Clonado de voz local',
    description:
      'Clona voces con Chatterbox (CPU) sin salir de tu equipo; ~3 GB de pesos.',
    ramGb: 6,
    diskGb: 4,
    arch: 'any',
  },
  {
    id: 'motion',
    label: 'Motion graphics y caricatura',
    description:
      'Animación de escenas con lip-sync (Rhubarb). Imagen linux/amd64: en Apple Silicon corre emulada.',
    ramGb: 1,
    diskGb: 1,
    arch: 'amd64',
  },
  {
    id: 'manim',
    label: 'Manim (diagramas y fórmulas)',
    description: 'Dibuja diagramas, gráficas y fórmulas animadas con Manim.',
    ramGb: 2,
    diskGb: 1,
    arch: 'any',
  },
  {
    id: 'avatares',
    label: 'Matte de avatares',
    description: 'Recorta el fondo de los avatares (BiRefNet + rembg, CPU).',
    ramGb: 3,
    diskGb: 1,
    arch: 'any',
  },
  {
    id: 'gpu',
    label: 'Worker GPU (NVIDIA)',
    description:
      'Video IA con Wan 2.2 y presentador que habla. Solo Linux con NVIDIA y su toolkit.',
    ramGb: 16,
    diskGb: 30,
    arch: 'linux-nvidia-amd64',
  },
];

/** Aviso de arquitectura por perfil según el equipo (`doctor` + plataforma). */
export const archNote = (
  profile: ProfileUiInfo,
  context: { gpuAvailable: boolean; platform: 'linux' | 'other' },
): { tone: StatusTone; message?: string } => {
  if (profile.arch === 'amd64') {
    return {
      tone: 'warning',
      message:
        'Imagen linux/amd64: fuera de x86-64 corre emulada (más lenta, pero funcional).',
    };
  }
  if (profile.arch === 'linux-nvidia-amd64') {
    return context.gpuAvailable
      ? { tone: 'ok' }
      : {
          tone: 'error',
          message:
            'Requiere Linux con GPU NVIDIA y el NVIDIA Container Toolkit. El diagnóstico lo marca como no disponible en este equipo.',
        };
  }
  return { tone: 'ok' };
};
