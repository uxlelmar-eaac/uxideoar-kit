/**
 * Niches the studio writes for. A vertical sets who the video talks to, how
 * the script is organised and how it closes; the user picks one in the profile
 * and a project can override it.
 */
export const VERTICAL_IDS = [
  'general',
  'educacion',
  'capacitacion',
  'marketing',
] as const;
export type VerticalId = (typeof VERTICAL_IDS)[number];
export const DEFAULT_VERTICAL: VerticalId = 'general';

export type VerticalTone = 'didactico' | 'cercano' | 'directo';

export interface Vertical {
  readonly id: VerticalId;
  readonly label: string;
  readonly description: string;
  /** Who watches; goes into the script prompt. */
  readonly audience: string;
  /** How the script is organised. */
  readonly structure: string;
  /** Default closing call to action. */
  readonly cta: string;
  readonly tone: VerticalTone;
  /** Template ids shown first in «Nuevo video». */
  readonly recommendedTemplates: readonly string[];
}

export const VERTICALS: readonly Vertical[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Videos para cualquier tema y público.',
    audience: 'público general en redes',
    structure: 'gancho, desarrollo con una idea por párrafo y cierre',
    cta: 'Invita a seguir la cuenta para ver el siguiente video.',
    tone: 'cercano',
    recommendedTemplates: [
      'reel-30-60',
      'tutorial-pasos',
      'explicacion-producto',
      'clase-5-min',
    ],
  },
  {
    id: 'educacion',
    label: 'Educación / cursos',
    description: 'Clases, lecciones y cápsulas para estudiantes.',
    audience: 'estudiantes que quieren entender y recordar el tema',
    structure:
      'objetivo de aprendizaje, explicación paso a paso, un ejemplo resuelto y un repaso final',
    cta: 'Propón un ejercicio breve para practicar e invita a la siguiente lección.',
    tone: 'didactico',
    recommendedTemplates: ['clase-5-min', 'tutorial-pasos', 'reel-30-60'],
  },
  {
    id: 'capacitacion',
    label: 'Capacitación empresarial',
    description: 'Inducción, procesos internos y formación de equipos.',
    audience:
      'colaboradores de una empresa que deben aplicar un proceso en su trabajo',
    structure:
      'para qué sirve, el procedimiento en pasos claros, errores comunes y la política o regla clave',
    cta: 'Cierra pidiendo aplicar el procedimiento y consultar al responsable del área ante dudas.',
    tone: 'directo',
    recommendedTemplates: [
      'tutorial-pasos',
      'clase-5-min',
      'explicacion-producto',
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing de producto',
    description: 'Lanzamientos, demos y anuncios de producto.',
    audience: 'clientes potenciales que aún no conocen el producto',
    structure:
      'problema del cliente, la solución, cómo funciona en la práctica, beneficios y prueba social',
    cta: 'Cierra con una llamada clara a probar o comprar el producto.',
    tone: 'cercano',
    recommendedTemplates: [
      'explicacion-producto',
      'reel-30-60',
      'tutorial-pasos',
    ],
  },
];

export const isVerticalId = (value: unknown): value is VerticalId =>
  typeof value === 'string' &&
  (VERTICAL_IDS as readonly string[]).includes(value);

export const verticalOf = (id: string | null | undefined): Vertical =>
  VERTICALS.find(vertical => vertical.id === id) ?? VERTICALS[0];
