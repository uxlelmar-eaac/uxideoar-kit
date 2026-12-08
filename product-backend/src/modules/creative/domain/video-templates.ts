import type { VerticalId } from './verticals';

/**
 * Templates per output format. A template fixes the length, the pace of the
 * scenes, the frame and the closing call; «Nuevo video» lists them filtered
 * and ordered by the vertical.
 */
export interface VideoTemplate {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly durationSeconds: number;
  /** Seconds each scene stays on screen: one script paragraph per scene. */
  readonly secondsPerScene: number;
  /** Studio format (frame and platform) the project starts with. */
  readonly formatId: string;
  /** Render template behind that format. */
  readonly renderTemplateId: string;
  /** Visual style for the scenes; null keeps the card default. */
  readonly visualStyleId: string | null;
  readonly cta: string;
  readonly structure: string;
  readonly verticals: readonly VerticalId[];
}

export const VIDEO_TEMPLATES: readonly VideoTemplate[] = [
  {
    id: 'reel-30-60',
    label: 'Reel 30–60 s',
    description:
      'Vertical 9:16, gancho en los primeros 3 segundos y escenas rápidas.',
    durationSeconds: 45,
    secondsPerScene: 4,
    formatId: 'instagram-reels',
    renderTemplateId: 'vertical-reel',
    visualStyleId: null,
    cta: 'Pide guardar el video o seguir la cuenta.',
    structure: 'gancho de una frase, tres ideas cortas y cierre',
    verticals: ['general', 'educacion', 'marketing'],
  },
  {
    id: 'clase-5-min',
    label: 'Clase 5 min',
    description:
      'Horizontal 16:9 con ritmo pausado para explicar un tema completo.',
    durationSeconds: 300,
    secondsPerScene: 12,
    formatId: 'youtube',
    renderTemplateId: 'explainer-horizontal',
    visualStyleId: 'blueprint',
    cta: 'Deja una pregunta o ejercicio para practicar.',
    structure:
      'objetivo, conceptos clave, ejemplo resuelto, repaso y ejercicio',
    verticals: ['educacion', 'capacitacion', 'general'],
  },
  {
    id: 'tutorial-pasos',
    label: 'Tutorial paso a paso',
    description: 'Horizontal 16:9, un paso por escena, numerado.',
    durationSeconds: 120,
    secondsPerScene: 8,
    formatId: 'youtube',
    renderTemplateId: 'explainer-horizontal',
    visualStyleId: 'paper-isometric',
    cta: 'Invita a seguir los pasos y compartir el resultado.',
    structure:
      'qué vas a lograr, pasos numerados (Paso 1, Paso 2…) y resultado final',
    verticals: ['educacion', 'capacitacion', 'general', 'marketing'],
  },
  {
    id: 'explicacion-producto',
    label: 'Explicación de producto',
    description:
      'Horizontal 16:9 para presentar un producto o una función nueva.',
    durationSeconds: 60,
    secondsPerScene: 6,
    formatId: 'youtube',
    renderTemplateId: 'explainer-horizontal',
    visualStyleId: 'neon-hologram',
    cta: 'Llama a probar el producto hoy.',
    structure:
      'problema, solución, demostración, beneficios y llamada a la acción',
    verticals: ['marketing', 'capacitacion', 'general'],
  },
];

export const findVideoTemplate = (
  id: string | null | undefined,
): VideoTemplate | null =>
  VIDEO_TEMPLATES.find(template => template.id === id) ?? null;

/** Recommended templates first (in the vertical's order), then the rest that fit it. */
export const templatesForVertical = (
  vertical: VerticalId,
  recommended: readonly string[],
): VideoTemplate[] => {
  const fits = VIDEO_TEMPLATES.filter(template =>
    template.verticals.includes(vertical),
  );
  const rank = (template: VideoTemplate) => {
    const index = recommended.indexOf(template.id);
    return index === -1 ? recommended.length : index;
  };
  return [...fits].sort((left, right) => rank(left) - rank(right));
};
