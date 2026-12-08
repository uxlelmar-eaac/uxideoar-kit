/**
 * Catalog of render templates.
 *
 * A template is product configuration, not user data: it lives here as a typed
 * constant so the engine, the API and the UI read the same source. Adding a
 * template means adding one entry, never a migration.
 */
export type RenderTemplateId =
  | 'explainer-horizontal'
  | 'vertical-reel'
  | 'quote-card'
  | 'feed-portrait';

/** Everything the render engine needs to frame one template. */
export interface RenderTemplateFrame {
  readonly width: number;
  readonly height: number;
  /** ffmpeg colour, `0xRRGGBB` or a CSS name. */
  readonly background: string;
  readonly textColor: string;
  readonly fontSize: number;
  readonly maxCharsPerLine: number;
  readonly maxLines: number;
}

export interface RenderTemplate {
  readonly id: RenderTemplateId;
  readonly name: string;
  readonly description: string;
  readonly frame: RenderTemplateFrame;
  /** Whether narration is the sensible default for this format. */
  readonly voiceRecommended: boolean;
}

export const DEFAULT_RENDER_TEMPLATE_ID: RenderTemplateId = 'explainer-horizontal';

export const RENDER_TEMPLATES: readonly RenderTemplate[] = [
  {
    id: 'explainer-horizontal',
    name: 'Explicativo horizontal',
    description: '16:9 para YouTube: el guion centrado sobre un fondo oscuro, con voz.',
    frame: {
      width: 1280,
      height: 720,
      background: '0x0f172a',
      textColor: 'white',
      fontSize: 40,
      maxCharsPerLine: 42,
      maxLines: 13,
    },
    voiceRecommended: true,
  },
  {
    id: 'vertical-reel',
    name: 'Reel vertical',
    description: '9:16 para redes: letra grande y pocas líneas por pantalla.',
    frame: {
      width: 1080,
      height: 1920,
      background: '0x111827',
      textColor: 'white',
      fontSize: 58,
      maxCharsPerLine: 24,
      maxLines: 16,
    },
    voiceRecommended: true,
  },
  {
    id: 'quote-card',
    name: 'Tarjeta de cita',
    description: '1:1 cuadrado: una idea corta con letra grande, sin narración.',
    frame: {
      width: 1080,
      height: 1080,
      background: '0x1f2937',
      textColor: 'white',
      fontSize: 68,
      maxCharsPerLine: 22,
      maxLines: 9,
    },
    voiceRecommended: false,
  },
  {
    id: 'feed-portrait',
    name: 'Feed portrait',
    description: '4:5 para el feed de Instagram y Facebook: más alto que el cuadrado, sin llegar a 9:16.',
    frame: {
      width: 1080,
      height: 1350,
      background: '0x111827',
      textColor: 'white',
      fontSize: 50,
      maxCharsPerLine: 28,
      maxLines: 12,
    },
    voiceRecommended: true,
  },
];

/** Returns the template with that id, or null when it is not in the catalog. */
export const findRenderTemplate = (id: string): RenderTemplate | null =>
  RENDER_TEMPLATES.find((template) => template.id === id) ?? null;

/** The template a job falls back to when its id is no longer in the catalog. */
export const fallbackRenderTemplate = (): RenderTemplate => RENDER_TEMPLATES[0];
