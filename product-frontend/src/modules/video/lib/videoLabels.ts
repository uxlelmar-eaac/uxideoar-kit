import type {
  CaptionStyle,
  LogoPosition,
  PublishPlatform,
  VideoCover,
  VideoQuality,
  VideoStatus,
  VideoSummary,
} from '../api/videos.api';

export const VIDEO_LIST_HREF = '/app/studio/videos';
export const videoHref = (id: string, view?: string) =>
  `${VIDEO_LIST_HREF}/${encodeURIComponent(id)}${view ? `?vista=${view}` : ''}`;

export const VIDEO_STATUS_LABEL: Record<VideoStatus, string> = {
  draft: 'Sin renderizar',
  rendering: 'Renderizando…',
  ready: 'Listo',
  failed: 'Falló',
};

/** Status names `StatusBadge` already knows how to colour. */
export const VIDEO_STATUS_BADGE: Record<VideoStatus, string> = {
  draft: 'DRAFT',
  rendering: 'RUNNING',
  ready: 'SUCCEEDED',
  failed: 'FAILED',
};

/** Render templates the backend ships; the catalog query brings the full frame data. */
export const FORMAT_LABEL: Record<string, string> = {
  'explainer-horizontal': 'Horizontal 16:9',
  'vertical-reel': 'Vertical 9:16',
  'quote-card': 'Cuadrado 1:1',
  'feed-portrait': 'Retrato 4:5',
};
export const formatLabel = (templateId: string) => FORMAT_LABEL[templateId] ?? templateId;
export const VERTICAL_FORMAT = 'vertical-reel';

export const QUALITY_HEIGHTS = [480, 720, 1080, 1440] as const;
export const QUALITY_FPS = [24, 30, 60] as const;
export const QUALITY_CRF_MIN = 16;
export const QUALITY_CRF_MAX = 32;
export const DEFAULT_QUALITY: VideoQuality = { height: null, fps: 30, crf: 23 };

export const CRF_PRESETS: Array<{ crf: number; label: string }> = [
  { crf: 18, label: 'Máxima' },
  { crf: 23, label: 'Equilibrada' },
  { crf: 28, label: 'Ligera' },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  burn: true,
  font: 'sans',
  sizeScale: 1,
  position: 'bottom',
  color: '#ffffff',
  highlightColor: '#facc15',
  highlight: false,
  box: false,
  uppercase: false,
};

export const CAPTION_FONT_LABEL: Record<CaptionStyle['font'], string> = {
  sans: 'Sans',
  serif: 'Serif',
  mono: 'Mono',
};

export const DEFAULT_COVER: VideoCover = { atMs: null, assetId: null, title: null };
export const MAX_COVER_TITLE_CHARS = 80;

export const LOGO_POSITION_LABEL: Record<LogoPosition, string> = {
  'top-left': 'Arriba izquierda',
  'top-right': 'Arriba derecha',
  'bottom-left': 'Abajo izquierda',
  'bottom-right': 'Abajo derecha',
};

export const PLATFORM_LABEL: Record<PublishPlatform, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  reels: 'Instagram',
  linkedin: 'LinkedIn',
};
export const PUBLISH_PLATFORMS: PublishPlatform[] = ['youtube', 'tiktok', 'reels', 'linkedin'];

export const MIN_CLIP_MS = 3_000;

/** `1:05`, or `12.4 s` under a minute. */
export function formatMs(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** YouTube chapter stamp: `0:00`, `1:05`, `1:02:03`. */
export function chapterStamp(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** Parses `1:05`, `65`, `65.5` or `1:02:03` into ms; null when it is not a time. */
export function parseStamp(text: string): number | null {
  const parts = text.trim().split(':');
  if (parts.length === 0 || parts.length > 3 || parts.some((part) => !/^\d+(?:[.,]\d+)?$/.test(part))) return null;
  const seconds = parts.reduce((sum, part) => sum * 60 + Number(part.replace(',', '.')), 0);
  return Math.round(seconds * 1000);
}

export function videoSubtitle(video: VideoSummary): string {
  const progress = video.inProgress[0];
  return [
    progress ? `Renderizando ${progress.progress} %` : VIDEO_STATUS_LABEL[video.status],
    video.formats.map(formatLabel).join(', ') || null,
    video.project?.title ?? video.script?.title ?? null,
    video.cutCount > 0 ? `${video.cutCount} cortes` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export const assetContentUrl = (assetId: number) => `/backend/assets/${assetId}/content`;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
