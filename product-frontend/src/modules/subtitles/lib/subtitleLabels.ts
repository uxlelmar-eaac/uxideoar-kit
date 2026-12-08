import type {
  ActiveMode,
  Anchor,
  BoxMode,
  ChunkingMode,
  MotionType,
  MotionUnit,
  TextAlign,
  TextCase,
} from '@/shared/subtitle-style';

export const ANCHOR_LABEL: Record<Anchor, string> = {
  'top-left': 'Arriba a la izquierda',
  'top-center': 'Arriba al centro',
  'top-right': 'Arriba a la derecha',
  'middle-left': 'Centro a la izquierda',
  'middle-center': 'Centro',
  'middle-right': 'Centro a la derecha',
  'bottom-left': 'Abajo a la izquierda',
  'bottom-center': 'Abajo al centro',
  'bottom-right': 'Abajo a la derecha',
};

export const ALIGN_LABEL: Record<TextAlign, string> = {
  left: 'Izquierda',
  center: 'Centro',
  right: 'Derecha',
};

export const CASE_LABEL: Record<TextCase, string> = {
  normal: 'Como está',
  upper: 'MAYÚSCULAS',
  lower: 'minúsculas',
  title: 'Tipo Título',
};

export const BOX_LABEL: Record<BoxMode, string> = {
  none: 'Sin caja',
  line: 'Una por línea',
  block: 'Un bloque',
};

export const CHUNKING_LABEL: Record<ChunkingMode, string> = {
  line: 'Frase completa',
  word: 'Palabra a palabra',
  short: 'De 2 a 3 palabras',
  count: 'N palabras',
};

export const MOTION_LABEL: Record<MotionType, string> = {
  none: 'Sin animación',
  fade: 'Fundido',
  pop: 'Pop',
  zoom: 'Zoom',
  bounce: 'Rebote',
  'slide-up': 'Desliza hacia arriba',
  'slide-down': 'Desliza hacia abajo',
  'slide-left': 'Desliza a la izquierda',
  'slide-right': 'Desliza a la derecha',
  blur: 'Desenfoque',
  typewriter: 'Máquina de escribir',
  wave: 'Ola',
  spin: 'Giro',
};

export const UNIT_LABEL: Record<MotionUnit, string> = {
  block: 'Bloque',
  word: 'Palabra',
  letter: 'Letra',
};

export const ACTIVE_LABEL: Record<ActiveMode, string> = {
  none: 'Sin resaltar',
  color: 'Color',
  'color-scale': 'Color y tamaño',
  pill: 'Píldora',
  karaoke: 'Karaoke',
  spoken: 'Solo lo dicho',
  underline: 'Subrayado',
};

export const WEIGHT_OPTIONS = [300, 400, 500, 600, 700, 800, 900] as const;

export const optionsOf = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }));
