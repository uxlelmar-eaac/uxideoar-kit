/**
 * Product formats: platform destinations mapped to ffmpeg templates.
 * Several destinations share a template when they share the same frame.
 */

export type VideoFormatId =
  | 'tiktok'
  | 'youtube-shorts'
  | 'instagram-reels'
  | 'instagram-stories'
  | 'facebook-reels'
  | 'snapchat'
  | 'pinterest'
  | 'threads'
  | 'youtube'
  | 'linkedin'
  | 'x'
  | 'facebook-landscape'
  | 'facebook'
  | 'instagram-square'
  | 'linkedin-square'
  | 'x-square'
  | 'instagram-feed'
  | 'facebook-feed';

export interface VideoFormatOption {
  readonly id: VideoFormatId;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly icon: string;
  readonly width: number;
  readonly height: number;
  readonly templateId: string;
}

export const DEFAULT_FORMAT_ID: VideoFormatId = 'youtube';

export const VIDEO_FORMATS: readonly VideoFormatOption[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    subtitle: '9:16',
    description: 'Vertical a pantalla completa para el feed de TikTok.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'youtube-shorts',
    name: 'YouTube Shorts',
    subtitle: '9:16',
    description: 'Vertical corto para el carrusel de Shorts.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'instagram-reels',
    name: 'Instagram Reels',
    subtitle: '9:16',
    description: 'Vertical para Reels en Instagram.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'instagram-stories',
    name: 'Instagram Stories',
    subtitle: '9:16',
    description: 'Vertical a pantalla completa para Stories de Instagram.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'facebook-reels',
    name: 'Facebook Reels',
    subtitle: '9:16',
    description: 'Vertical para Reels y Stories de Facebook.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    subtitle: '9:16',
    description: 'Vertical a pantalla completa para Snapchat.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    subtitle: '9:16',
    description: 'Vertical para Idea Pins y video en Pinterest.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'threads',
    name: 'Threads',
    subtitle: '9:16',
    description: 'Vertical para clips en Threads.',
    icon: '▮',
    width: 1080,
    height: 1920,
    templateId: 'vertical-reel',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: '16:9',
    description: 'Horizontal clásico para YouTube y pantallas anchas.',
    icon: '▣',
    width: 1280,
    height: 720,
    templateId: 'explainer-horizontal',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    subtitle: '16:9',
    description: 'Horizontal para el feed profesional de LinkedIn.',
    icon: '▣',
    width: 1280,
    height: 720,
    templateId: 'explainer-horizontal',
  },
  {
    id: 'x',
    name: 'X',
    subtitle: '16:9',
    description: 'Horizontal para el timeline de X.',
    icon: '▣',
    width: 1280,
    height: 720,
    templateId: 'explainer-horizontal',
  },
  {
    id: 'facebook-landscape',
    name: 'Facebook horizontal',
    subtitle: '16:9',
    description: 'Horizontal para anuncios y posts anchos en Facebook.',
    icon: '▣',
    width: 1280,
    height: 720,
    templateId: 'explainer-horizontal',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: '1:1 · Feed',
    description: 'Cuadrado versátil para el feed de Facebook.',
    icon: '❑',
    width: 1080,
    height: 1080,
    templateId: 'quote-card',
  },
  {
    id: 'instagram-square',
    name: 'Instagram cuadrado',
    subtitle: '1:1',
    description: 'Cuadrado para carruseles y posts clásicos de Instagram.',
    icon: '❑',
    width: 1080,
    height: 1080,
    templateId: 'quote-card',
  },
  {
    id: 'linkedin-square',
    name: 'LinkedIn cuadrado',
    subtitle: '1:1',
    description: 'Cuadrado para posts compactos en LinkedIn.',
    icon: '❑',
    width: 1080,
    height: 1080,
    templateId: 'quote-card',
  },
  {
    id: 'x-square',
    name: 'X cuadrado',
    subtitle: '1:1',
    description: 'Cuadrado para clips en el timeline de X.',
    icon: '❑',
    width: 1080,
    height: 1080,
    templateId: 'quote-card',
  },
  {
    id: 'instagram-feed',
    name: 'Instagram Feed',
    subtitle: '4:5',
    description: 'Portrait óptimo para el feed de Instagram.',
    icon: '▥',
    width: 1080,
    height: 1350,
    templateId: 'feed-portrait',
  },
  {
    id: 'facebook-feed',
    name: 'Facebook Feed',
    subtitle: '4:5',
    description: 'Portrait para el feed móvil de Facebook.',
    icon: '▥',
    width: 1080,
    height: 1350,
    templateId: 'feed-portrait',
  },
];

export const getVideoFormat = (id: string): VideoFormatOption =>
  VIDEO_FORMATS.find((format) => format.id === id) ??
  VIDEO_FORMATS.find((format) => format.id === DEFAULT_FORMAT_ID)!;

export const formatIdFromTemplateId = (templateId: string): VideoFormatId => {
  const match = VIDEO_FORMATS.find((format) => format.templateId === templateId);
  return match?.id ?? DEFAULT_FORMAT_ID;
};

export const isVideoFormatId = (id: string): id is VideoFormatId =>
  VIDEO_FORMATS.some((format) => format.id === id);
