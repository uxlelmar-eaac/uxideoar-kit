import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import {
  buildAss,
  createFontResolver,
  createTextMeasurer,
  parseFontMetrics,
  roundedRectPath,
  subtitleStyleSchema,
  type SubtitleCue,
  type SubtitleStyleInput,
} from './index';

const fontsDir = join(__dirname, '..', '..', '..', 'assets', 'subtitle-fonts');
const canvas = { width: 1080, height: 1920 };
const resolveFont = createFontResolver();
const cue: SubtitleCue = {
  startMs: 0,
  endMs: 2000,
  text: 'Hola mundo de videos',
  words: [
    { text: 'Hola', startMs: 0, endMs: 400 },
    { text: 'mundo', startMs: 450, endMs: 900 },
    { text: 'de', startMs: 950, endMs: 1100 },
    { text: 'videos', startMs: 1150, endMs: 1900 },
  ],
};
const dialogues = (input: SubtitleStyleInput) =>
  buildAss({
    canvas,
    cues: [cue],
    styles: { main: subtitleStyleSchema.parse(input) },
    mainStyleId: 'main',
    resolveFont,
  })
    .split('\n')
    .filter(line => line.startsWith('Dialogue:'));
const positionsOf = (lines: string[]) =>
  lines
    .map(line => /\\pos\((\d+),(\d+)\)/.exec(line))
    .filter(Boolean)
    .map(match => Number(match![2]));

describe('subtitle-style font metrics', () => {
  it('reads advances like fontkit and the libass height', () => {
    for (const file of ['dejavu/DejaVuSans-700.ttf', 'anton/Anton-400.ttf']) {
      const bytes = readFileSync(join(fontsDir, file));
      const metrics = parseFontMetrics(bytes)!;
      const font = fontkit.create(bytes) as unknown as {
        'OS/2': { winAscent: number; winDescent: number };
        glyphForCodePoint(codePoint: number): { advanceWidth: number };
      };
      const os2 = font['OS/2'];
      expect(metrics.height).toBe(os2.winAscent + os2.winDescent);
      for (const letter of 'Añade énfasis ¡ya! 123') {
        const glyph = font.glyphForCodePoint(letter.codePointAt(0)!);
        expect(metrics.advanceOf(letter.codePointAt(0)!)).toBe(glyph.advanceWidth);
      }
    }
    expect(parseFontMetrics(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it('measures with the face metrics and estimates without them', () => {
    const face = resolveFont({ source: 'catalog', id: 'anton' }, 400, false);
    const metrics = parseFontMetrics(readFileSync(join(fontsDir, face.file)));
    const real = createTextMeasurer(() => metrics)(face, 'MMMM');
    const estimate = createTextMeasurer(() => null)(face, 'MMMM');
    expect(real).toBeGreaterThan(0);
    expect(real).not.toBeCloseTo(estimate, 2);
  });
});

describe('subtitle-style layout', () => {
  it('rounds box corners and keeps square ones square', () => {
    expect(roundedRectPath(100, 40, 0)).toBe('m 0 0 l 100 0 100 40 0 40');
    expect(roundedRectPath(100, 40, 1)).toMatch(/^m 20 0 l 80 0 b /);
  });

  it('places each line on its own event and honours spacing below 1', () => {
    const style = { chunking: { maxCharsPerLine: 10, maxLines: 2 } } as const;
    const tight = positionsOf(
      dialogues({ ...style, text: { lineSpacing: 0.8 } }).filter(line =>
        line.startsWith('Dialogue: 3,'),
      ),
    );
    const loose = positionsOf(
      dialogues({ ...style, text: { lineSpacing: 1.6 } }).filter(line =>
        line.startsWith('Dialogue: 3,'),
      ),
    );
    expect(tight).toHaveLength(2);
    expect(tight[1] - tight[0]).toBeLessThan(loose[1] - loose[0]);
    expect(tight[1] - tight[0]).toBe(Math.round(54 * 0.8));
    expect(tight[1]).toBe(loose[1]);
  });

  it('slides every word in on its own event with \\move', () => {
    const lines = dialogues({
      enter: { type: 'slide-up', unit: 'word', durationMs: 300, staggerMs: 100 },
    }).filter(line => line.startsWith('Dialogue: 3,'));
    expect(lines).toHaveLength(4);
    lines.forEach((line, index) => {
      expect(line).toMatch(
        new RegExp(`\\\\move\\(\\d+,\\d+,\\d+,\\d+,${index * 100},${index * 100 + 300}\\)`),
      );
      expect(line.match(/\\1a&HFF&\\2a&HFF&\\3a&HFF&\\4a&HFF&/g)!.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('fades the box in with the first word of a word-by-word entrance', () => {
    const boxes = dialogues({
      enter: { type: 'slide-up', unit: 'word', durationMs: 300, staggerMs: 100 },
      box: { mode: 'line', radius: 0.5 },
    }).filter(line => line.startsWith('Dialogue: 0,'));
    expect(boxes.length).toBeGreaterThan(0);
    boxes.forEach(line => expect(line).toContain('\\fad(300,0)'));
  });

  it('slides the whole block, boxes included', () => {
    const lines = dialogues({
      enter: { type: 'slide-left', unit: 'block', durationMs: 250 },
      box: { mode: 'block', radius: 0.5 },
    });
    expect(lines.every(line => line.includes('\\move('))).toBe(true);
    expect(lines.filter(line => line.includes('\\p1'))).toHaveLength(1);
  });
});
