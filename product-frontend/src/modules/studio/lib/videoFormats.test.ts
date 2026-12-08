import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMAT_ID,
  formatIdFromTemplateId,
  getVideoFormat,
  VIDEO_FORMATS,
} from './videoFormats';

describe('videoFormats', () => {
  it('incluye todos los destinos de producto', () => {
    expect(VIDEO_FORMATS.map((format) => format.id)).toEqual([
      'tiktok',
      'youtube-shorts',
      'instagram-reels',
      'instagram-stories',
      'facebook-reels',
      'snapchat',
      'pinterest',
      'threads',
      'youtube',
      'linkedin',
      'x',
      'facebook-landscape',
      'facebook',
      'instagram-square',
      'linkedin-square',
      'x-square',
      'instagram-feed',
      'facebook-feed',
    ]);
  });

  it('mapea cada destino a la plantilla ffmpeg de su ratio', () => {
    const byTemplate = (templateId: string) =>
      VIDEO_FORMATS.filter((format) => format.templateId === templateId).map(
        (format) => format.id,
      );

    expect(byTemplate('vertical-reel')).toEqual([
      'tiktok',
      'youtube-shorts',
      'instagram-reels',
      'instagram-stories',
      'facebook-reels',
      'snapchat',
      'pinterest',
      'threads',
    ]);
    expect(byTemplate('explainer-horizontal')).toEqual([
      'youtube',
      'linkedin',
      'x',
      'facebook-landscape',
    ]);
    expect(byTemplate('quote-card')).toEqual([
      'facebook',
      'instagram-square',
      'linkedin-square',
      'x-square',
    ]);
    expect(byTemplate('feed-portrait')).toEqual([
      'instagram-feed',
      'facebook-feed',
    ]);
  });

  it('recupera formatId desde templateId (primer match del catálogo)', () => {
    expect(formatIdFromTemplateId('vertical-reel')).toBe('tiktok');
    expect(formatIdFromTemplateId('explainer-horizontal')).toBe('youtube');
    expect(formatIdFromTemplateId('quote-card')).toBe('facebook');
    expect(formatIdFromTemplateId('feed-portrait')).toBe('instagram-feed');
    expect(formatIdFromTemplateId('desconocido')).toBe('youtube');
  });

  it('usa youtube como fallback de getVideoFormat', () => {
    expect(getVideoFormat('no-existe').id).toBe(DEFAULT_FORMAT_ID);
    expect(getVideoFormat('youtube').templateId).toBe('explainer-horizontal');
  });
});
