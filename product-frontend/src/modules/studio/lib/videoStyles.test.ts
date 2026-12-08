import { describe, expect, it } from 'vitest';
import { getVideoStyle, preferredFormatLabel, VIDEO_STYLES } from './videoStyles';

describe('videoStyles', () => {
  it('incluye las seis temáticas', () => {
    expect(VIDEO_STYLES.map((style) => style.id)).toEqual([
      'noticiero',
      'explicativo',
      'reel',
      'documental',
      'cita',
      'animado-3d',
    ]);
  });

  it('el estilo Pixar sugiere vertical y su estilo visual 3D', () => {
    const pixar = getVideoStyle('animado-3d');
    expect(pixar.name).toBe('Estilo Pixar');
    expect(pixar.preferredFormatId).toBe('tiktok');
    expect(pixar.defaultVisualStyleId).toBe('animated-3d');
  });

  it('sugiere formato de plataforma sin bloquear', () => {
    expect(getVideoStyle('reel').preferredFormatId).toBe('tiktok');
    expect(getVideoStyle('cita').preferredFormatId).toBe('facebook');
    expect(preferredFormatLabel(getVideoStyle('explicativo'))).toBe('YouTube');
  });
});
