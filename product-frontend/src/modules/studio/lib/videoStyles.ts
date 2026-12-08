import type { ScriptDraftTone } from '../api/render-jobs.api';
import type { VideoFormatId } from './videoFormats';
import { getVideoFormat } from './videoFormats';
import type { VisualStyleId } from './visualStyles';

/** Built-in thematic ids; user styles may use any kebab-case id from the API. */
export type VideoStyleId =
  | 'noticiero'
  | 'explicativo'
  | 'reel'
  | 'documental'
  | 'cita'
  | 'animado-3d'
  | (string & {});

export type StyleLookId = 'plano' | 'barra' | 'fijo' | 'mono' | 'calido';

/**
 * Legacy UX shape for the composer. Full cards (skill + stages) live in the
 * backend StyleCard registry and are mapped via useStyleCards.
 */
export interface VideoStyle {
  readonly id: VideoStyleId;
  readonly name: string;
  readonly description: string;
  readonly icon: string;
  /** Suggested platform format when the user picks this style (overridable in the rail). */
  readonly preferredFormatId: VideoFormatId;
  readonly defaultTone: ScriptDraftTone;
  readonly defaultLookId: StyleLookId;
  readonly voiceRecommended: boolean;
  /** Visual style the card suggests for new videos (backend `defaultVisualStyleId`). */
  readonly defaultVisualStyleId?: VisualStyleId;
}

export const DEFAULT_STYLE_ID: VideoStyleId = 'explicativo';

export const VIDEO_STYLES: readonly VideoStyle[] = [
  {
    id: 'noticiero',
    name: 'Noticiero',
    description:
      'Tu noticiero para TikTok o YouTube: le das un tema o uno o más enlaces, investiga fuentes, te escribe el guion, narras y arma el episodio o un short.',
    icon: '▣',
    preferredFormatId: 'tiktok',
    defaultTone: 'directo',
    defaultLookId: 'barra',
    voiceRecommended: true,
  },
  {
    id: 'explicativo',
    name: 'Explicativo',
    description:
      'Explica cualquier tema con claridad: guion didáctico, texto legible y voz que acompaña el razonamiento.',
    icon: '▦',
    preferredFormatId: 'youtube',
    defaultTone: 'didactico',
    defaultLookId: 'plano',
    voiceRecommended: true,
  },
  {
    id: 'reel',
    name: 'Reel',
    description:
      'Un reel corto y cercano: gancho rápido, pasos o gag, y cierre listo para redes.',
    icon: '▮',
    preferredFormatId: 'tiktok',
    defaultTone: 'cercano',
    defaultLookId: 'calido',
    voiceRecommended: true,
  },
  {
    id: 'documental',
    name: 'Documental',
    description:
      'Pieza con tono de documental: frases pausadas y material visual; por defecto sin narración sintética.',
    icon: '◈',
    preferredFormatId: 'youtube',
    defaultTone: 'cercano',
    defaultLookId: 'mono',
    voiceRecommended: false,
  },
  {
    id: 'cita',
    name: 'Cita',
    description:
      'Una idea corta en formato cuadrado: tipografía grande, sin narración por defecto.',
    icon: '❝',
    preferredFormatId: 'facebook',
    defaultTone: 'directo',
    defaultLookId: 'fijo',
    voiceRecommended: false,
  },
  {
    id: 'animado-3d',
    name: 'Estilo Pixar',
    description:
      'Video animado en 3D con look de película familiar: personajes entrañables, luz cálida y un guion de gancho a llamado a la acción, ideal para anuncios y redes.',
    icon: '✦',
    preferredFormatId: 'tiktok',
    defaultTone: 'cercano',
    defaultLookId: 'calido',
    voiceRecommended: true,
    defaultVisualStyleId: 'animated-3d',
  },
];

export const getVideoStyle = (id: string): VideoStyle =>
  VIDEO_STYLES.find((style) => style.id === id) ?? VIDEO_STYLES[1];

export const preferredFormatLabel = (style: VideoStyle): string =>
  getVideoFormat(style.preferredFormatId).name;
