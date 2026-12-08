/**
 * Visual styles the render understands (backend `render/domain/visual-style.ts`).
 * Ids travel to the API as they are; labels and hints are what the user reads.
 */
export const VISUAL_STYLES = [
  {
    id: 'neon-hologram',
    label: 'Holograma neón',
    hint: 'Luz proyectada, scanlines y glitches.',
    swatch: 'linear-gradient(135deg, #05010f 20%, #00e5ff 55%, #ff00e5 90%)',
    requiresImages: false,
  },
  {
    id: 'neon-cyberpunk',
    label: 'Neón cyberpunk',
    hint: 'Noche, contraste alto y resplandor.',
    swatch: 'linear-gradient(135deg, #0a0618 25%, #ff3cb4 60%, #3c5aff 95%)',
    requiresImages: false,
  },
  {
    id: 'paper-cutout',
    label: 'Papel recortado',
    hint: 'Collage de capas de papel en 2D.',
    swatch: 'linear-gradient(160deg, #efe6d2 45%, #e98a5b 46%, #e98a5b 70%, #5b8ee9 71%)',
    requiresImages: true,
  },
  {
    id: 'paper-isometric',
    label: 'Isométrico 3D',
    hint: 'Maqueta de papel vista en ángulo.',
    swatch: 'linear-gradient(120deg, #e8eef5 40%, #9fc5e8 41%, #9fc5e8 65%, #f6b26b 66%)',
    requiresImages: true,
  },
  {
    id: 'blueprint',
    label: 'Plano azul',
    hint: 'Líneas técnicas blancas sobre azul.',
    swatch: 'repeating-linear-gradient(0deg, #0b3d91 0 9px, #5f86c9 9px 10px), #0b3d91',
    requiresImages: false,
  },
  {
    id: 'thermal',
    label: 'Cámara térmica',
    hint: 'Mapa de calor de azul a amarillo.',
    swatch: 'linear-gradient(90deg, #14002e, #7a00a0, #e61e28, #ff8c00, #ffff9c)',
    requiresImages: false,
  },
  {
    id: 'anime',
    label: 'Anime',
    hint: 'Ilustración cel-shading, colores planos.',
    swatch: 'linear-gradient(180deg, #7ec8ff 55%, #fdf6e3 56%)',
    requiresImages: true,
  },
  {
    id: 'digital-rain',
    label: 'Matrix',
    hint: 'Verde monocromo con lluvia de código.',
    swatch: 'repeating-linear-gradient(90deg, #000 0 6px, #1fbf3a 6px 8px)',
    requiresImages: false,
  },
  {
    id: 'watercolor',
    label: 'Acuarela',
    hint: 'Pinceladas suaves sobre papel.',
    swatch:
      'radial-gradient(circle at 30% 40%, #f4a6a6 0 25%, transparent 45%), radial-gradient(circle at 70% 60%, #8fc1e3 0 25%, #faf7f0 50%)',
    requiresImages: true,
  },
  {
    id: 'claymation',
    label: 'Plastilina',
    hint: 'Stop-motion con figuras de arcilla.',
    swatch: 'radial-gradient(circle at 50% 55%, #e0763c 0 30%, #f2d7b6 32%)',
    requiresImages: true,
  },
  {
    id: 'animated-3d',
    label: 'Pixar',
    hint: 'Animación 3D cálida de película familiar.',
    swatch: 'radial-gradient(circle at 50% 42%, #ffd28a 0 20%, #f59e5b 21% 34%, #fbe3c4 36%)',
    requiresImages: true,
  },
] as const;

export type VisualStyleId = (typeof VISUAL_STYLES)[number]['id'];

/** No visual style: the video keeps the look's own colour. */
export type VisualStyleChoice = VisualStyleId | null;

export const isVisualStyleId = (value: unknown): value is VisualStyleId =>
  typeof value === 'string' && VISUAL_STYLES.some(style => style.id === value);

/** Unknown or stale ids (an old draft, a card with a removed style) become "none". */
export const visualStyleChoiceOf = (value: unknown): VisualStyleChoice =>
  isVisualStyleId(value) ? value : null;

/** Request fragment: the field is left out when there is no style. */
export const visualStyleField = (
  visualStyleId: VisualStyleChoice | undefined,
): { visualStyleId?: VisualStyleId } => (visualStyleId ? { visualStyleId } : {});
