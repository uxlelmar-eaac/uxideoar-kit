import { describe, expect, it } from 'vitest';
import { classicSubtitleStyle, findSystemStyle } from '@/shared/subtitle-style';
import { cueWindow, fontSourcesOf, formatOfTemplate, previewAss, SAMPLE_CUES } from './previewAss';

describe('previewAss', () => {
  it('builds the sample with the shared generator in the chosen frame', () => {
    const { ass, faces, fellBack } = previewAss({
      styles: { main: classicSubtitleStyle() },
      mainStyleId: 'main',
      format: '9:16',
    });
    expect(ass).toContain('PlayResX: 1080');
    expect(ass).toContain('PlayResY: 1920');
    expect(ass).toContain('subtítulos');
    expect(faces.length).toBeGreaterThan(0);
    expect(fellBack).toBe(false);
  });

  it('notices a user font that is gone', () => {
    const style = {
      ...classicSubtitleStyle(),
      text: { ...classicSubtitleStyle().text, font: { source: 'user' as const, id: 'Borrada' } },
    };
    expect(
      previewAss({ styles: { main: style }, mainStyleId: 'main', format: '1:1' }).fellBack,
    ).toBe(true);
  });

  it('lists catalog urls on the backend proxy and user fonts by id', () => {
    const redes = findSystemStyle('redes')!.style;
    const { faces } = previewAss({
      styles: { main: redes },
      mainStyleId: 'main',
      format: '16:9',
      cues: SAMPLE_CUES,
    });
    const sources = fontSourcesOf(
      [
        ...faces,
        {
          family: 'Mia',
          bold: false,
          weight: 400,
          italic: false,
          source: 'user',
          file: 'u1',
          fellBack: false,
        },
      ],
      'http://x.test',
    );
    expect(
      sources.catalog.every(url => url.startsWith('http://x.test/backend/subtitle-fonts/catalog/')),
    ).toBe(true);
    expect(sources.user).toEqual(['u1']);
  });

  it('maps templates to frames and windows to cue times', () => {
    expect(formatOfTemplate('explainer-horizontal')).toBe('16:9');
    expect(formatOfTemplate(null)).toBe('9:16');
    expect(cueWindow(SAMPLE_CUES, 1, 4)).toEqual({
      fromMs: SAMPLE_CUES[1].startMs - 200,
      loopMs: SAMPLE_CUES[1].endMs - SAMPLE_CUES[1].startMs + 700,
    });
  });
});
