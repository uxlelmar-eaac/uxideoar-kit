/**
 * Catálogo tipado de perfiles del Kit. `core` (db + backend + frontend) siempre
 * corre; el resto son sidecars opt-in que el Kit conecta solos al activarlos
 * (escribe su `*_URL` interna y genera su `*_TOKEN` si faltaba).
 */
export type KitProfileId =
  'worker' | 'voz' | 'motion' | 'manim' | 'avatares' | 'gpu';

export const KIT_PROFILE_IDS = [
  'worker',
  'voz',
  'motion',
  'manim',
  'avatares',
  'gpu',
] as const satisfies readonly KitProfileId[];

export interface KitProfile {
  readonly id: KitProfileId;
  /** Etiqueta visible en UI (español). */
  readonly label: string;
  readonly description: string;
  /** Servicio de compose que levanta el perfil (`worker` no es sidecar). */
  readonly composeService: string;
  /** Nombre de la imagen GHCR (`backend` comparte imagen con `worker`). */
  readonly composeImage?: string;
  /** Variables `*_URL` / `*_TOKEN` del `.env` del producto. */
  readonly envUrlVar?: string;
  readonly envTokenVar?: string;
  /** URL interna que el backend del producto consume por DNS de compose. */
  readonly internalUrl?: string;
  /** Consumo estimado para la UI. */
  readonly ramGb: number;
  readonly diskGb: number;
  /** Restricción de arquitectura que `doctor` y la UI comunican. */
  readonly arch: 'any' | 'amd64' | 'linux-nvidia-amd64';
}

export const KIT_PROFILES: Readonly<Record<KitProfileId, KitProfile>> = {
  worker: {
    id: 'worker',
    label: 'Worker de render dedicado',
    description:
      'Segundo contenedor que renderiza en paralelo mientras la API solo encola. Ideal si renderizas mientras editas.',
    composeService: 'worker',
    composeImage: 'uxideoar-backend',
    ramGb: 2,
    diskGb: 0,
    arch: 'any',
  },
  voz: {
    id: 'voz',
    label: 'Clonado de voz local',
    description:
      'Clona una voz con Chatterbox Multilingual sin salir del equipo (CPU; ~10 s por segundo de audio, ~3 GB de pesos).',
    composeService: 'voice-clone',
    composeImage: 'uxideoar-voice-clone',
    envUrlVar: 'VOICE_CLONE_URL',
    envTokenVar: 'VOICE_CLONE_TOKEN',
    internalUrl: 'http://voice-clone:4400',
    ramGb: 6,
    diskGb: 4,
    arch: 'any',
  },
  motion: {
    id: 'motion',
    label: 'Motion graphics y caricatura',
    description:
      'Animación de escenas (motion graphics, pizarra, caricatura 2D con lip-sync de Rhubarb) y presentador 2D.',
    composeService: 'motion',
    composeImage: 'uxideoar-motion',
    envUrlVar: 'MOTION_RENDERER_URL',
    envTokenVar: 'MOTION_RENDERER_TOKEN',
    internalUrl: 'http://motion:4100',
    ramGb: 1,
    diskGb: 1,
    arch: 'amd64',
  },
  manim: {
    id: 'manim',
    label: 'Manim (diagramas y fórmulas)',
    description:
      'Dibuja diagramas, gráficas y fórmulas matemáticas animadas con Manim.',
    composeService: 'manim',
    composeImage: 'uxideoar-manim',
    envUrlVar: 'MANIM_RENDERER_URL',
    envTokenVar: 'MANIM_RENDERER_TOKEN',
    internalUrl: 'http://manim:4200',
    ramGb: 2,
    diskGb: 1,
    arch: 'any',
  },
  avatares: {
    id: 'avatares',
    label: 'Matte de avatares',
    description:
      'Recorta el fondo de las fotos de avatares (BiRefNet lite + rembg, CPU) para presentadores sin fondo.',
    composeService: 'matte',
    composeImage: 'uxideoar-matte',
    envUrlVar: 'MATTE_URL',
    envTokenVar: 'MATTE_TOKEN',
    internalUrl: 'http://matte:4410',
    ramGb: 3,
    diskGb: 1,
    arch: 'any',
  },
  gpu: {
    id: 'gpu',
    label: 'Worker GPU (NVIDIA)',
    description:
      'Video IA con Wan 2.2 y presentador que habla (InfiniteTalk). Requiere Linux con NVIDIA y su toolkit de contenedores.',
    composeService: 'gpu',
    composeImage: 'uxideoar-gpu',
    envUrlVar: 'GPU_WORKER_URL',
    envTokenVar: 'GPU_WORKER_TOKEN',
    internalUrl: 'http://gpu:4300',
    ramGb: 16,
    diskGb: 30,
    arch: 'linux-nvidia-amd64',
  },
};

export const isKitProfileId = (value: string): value is KitProfileId =>
  (KIT_PROFILE_IDS as readonly string[]).includes(value);

/** Ids de perfil activos leídos de la configuración, saneados y sin duplicados. */
export const sanitizeActiveProfiles = (
  raw: readonly string[] | undefined,
): KitProfileId[] => {
  if (!raw) return [];
  const seen = new Set<KitProfileId>();
  for (const item of raw) {
    if (isKitProfileId(item)) seen.add(item);
  }
  return KIT_PROFILE_IDS.filter(id => seen.has(id));
};
