import type { RenderTemplateFrame } from '../api/render-jobs.api';

/** Screen aspect chosen in the composer (not the thematic style). */
export type VideoFormat = 'horizontal' | 'vertical' | 'square';

/** @deprecated Use VideoFormat */
export type TemplateOrientation = VideoFormat;

export const HORIZONTAL_TEMPLATE_ID = 'explainer-horizontal';
export const VERTICAL_TEMPLATE_ID = 'vertical-reel';
export const SQUARE_TEMPLATE_ID = 'quote-card';

export const formatFromFrame = (frame: RenderTemplateFrame): VideoFormat => {
  if (frame.width === frame.height) {
    return 'square';
  }
  return frame.width > frame.height ? 'horizontal' : 'vertical';
};

/** @deprecated Use formatFromFrame */
export const orientationFromFrame = formatFromFrame;

export const formatLabel = (format: VideoFormat): string => {
  if (format === 'horizontal') {
    return 'Horizontal';
  }
  if (format === 'vertical') {
    return 'Vertical';
  }
  return 'Cuadrado';
};

/** @deprecated Use formatLabel */
export const orientationLabel = formatLabel;

/** Maps a composer format to the ffmpeg render template id. */
export const templateIdForFormat = (format: VideoFormat): string => {
  if (format === 'vertical') {
    return VERTICAL_TEMPLATE_ID;
  }
  if (format === 'square') {
    return SQUARE_TEMPLATE_ID;
  }
  return HORIZONTAL_TEMPLATE_ID;
};

/** @deprecated Use templateIdForFormat with vertical|horizontal */
export const templateIdForOrientation = (
  orientation: 'horizontal' | 'vertical',
): string => templateIdForFormat(orientation);

export const formatFromTemplateId = (templateId: string): VideoFormat => {
  if (templateId === VERTICAL_TEMPLATE_ID) {
    return 'vertical';
  }
  if (templateId === SQUARE_TEMPLATE_ID) {
    return 'square';
  }
  return 'horizontal';
};
