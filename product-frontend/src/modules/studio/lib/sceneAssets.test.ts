import { describe, expect, it } from 'vitest';
import { distributablePhotoIds } from './sceneAssets';

const image = (id: number, name: string, extra: object = {}) => ({
  id,
  name,
  kind: 'IMAGE',
  mimeType: 'image/jpeg',
  ...extra,
});

describe('distributablePhotoIds', () => {
  it('skips brand logos, logo-like names, duplicates and audio', () => {
    const ids = distributablePhotoIds([
      image(53, 'og-landing-9x16.jpg'),
      image(47, 'uxcupar-isotipo.webp'),
      image(46, 'marca.webp', { usage: [{ kind: 'brand' }] }),
      image(45, 'Logo_final.png'),
      image(50, 'og-landing.jpg', { duplicateOf: 41 }),
      { id: 9, name: 'musica.mp3', kind: 'AUDIO', mimeType: 'audio/mpeg' },
      image(41, 'og-landing.jpg'),
    ]);
    expect(ids).toEqual([53, 41]);
  });

  it('keeps photos whose name merely contains the letters', () => {
    expect(distributablePhotoIds([image(1, 'biologia-clase.jpg')])).toEqual([1]);
  });
});
