import { findSystemStyle } from '../../../shared/subtitle-style';
import {
  classicSubtitles,
  parseRenderSubtitles,
  subtitlesBurn,
  subtitlesOfStyle,
  withBurn,
} from './render-subtitles';

describe('render subtitles', () => {
  it('reads first-version caption styles as v2', () => {
    const subs = parseRenderSubtitles({
      font: 'mono',
      sizeScale: 1.2,
      position: 'top',
      color: '#ffffff',
      highlightColor: '#ff0000',
      highlight: true,
      box: false,
      uppercase: true,
      burn: true,
    });
    expect(subs?.styles.main.text.font).toEqual({
      source: 'catalog',
      id: 'jetbrains-mono',
    });
    expect(subs?.styles.main.position.anchor).toMatch(/^top/);
  });

  it('keeps v2 with valid ranges only', () => {
    const pill = findSystemStyle('pill')!.style;
    const stored: unknown = JSON.parse(
      JSON.stringify({
        ...subtitlesOfStyle(findSystemStyle('redes')!.style, {
          styles: { p: pill },
        }),
        ranges: [
          { fromCue: 1, toCue: 2, styleId: 'p' },
          { fromCue: 3, toCue: 1, styleId: 'p' },
          { fromCue: 0, toCue: 0, styleId: 'gone' },
        ],
      }),
    );
    const subs = parseRenderSubtitles(stored)!;
    expect(Object.keys(subs.styles)).toEqual(['main', 'p']);
    expect(subs.ranges).toEqual([{ fromCue: 1, toCue: 2, styleId: 'p' }]);
    expect(parseRenderSubtitles({ version: 2, styles: {} })).toBeNull();
    expect(parseRenderSubtitles(null)).toBeNull();
  });

  it('switches burning everywhere (social export)', () => {
    expect(subtitlesBurn(classicSubtitles())).toBe(true);
    expect(subtitlesBurn(withBurn(classicSubtitles(), false))).toBe(false);
    expect(subtitlesBurn(null)).toBe(true);
  });
});
