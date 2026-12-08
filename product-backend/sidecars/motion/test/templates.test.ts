import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { parsePayload, TASKS } from '../src/payload.ts';
import { paletteFor } from '../src/theme.ts';
import { TEMPLATES } from '../src/templates/index.ts';
import { parseStat, topTitleMaxWidth } from '../src/templates/motion-graphics.ts';
import { diagramDataOf } from '../src/templates/diagram.ts';

const SPECS: Record<string, Array<Record<string, unknown>>> = {
  'motion-graphics': [{ layout: 'title' }, { layout: 'bullets', bullets: ['a', 'b'] }, { layout: 'stat', stat: { value: '$1.5M', label: 'x' } }, { layout: 'quote' }, { layout: 'lower-third' }],
  whiteboard: [{}, { handwriting: false, icons: ['gear', 'unknown'] }],
  cartoon: [{}, { character: 'robot', action: 'walk', setting: 'park', speech: 'Hola' }, { character: 'cat', action: 'jump', setting: 'space' }, { character: 'kid', action: 'point', setting: 'office' }],
  diagram: ['bars', 'line', 'pie', 'flow', 'timeline', 'formula', 'compare'].map((chart) => ({ chart })),
  'avatar-2d': [{}, { character: 'blob' }],
};

describe('templates', () => {
  for (const task of TASKS) {
    for (const [width, height] of [[320, 180], [180, 320]]) {
      it(`${task} draws every variant at ${width}x${height} without failing`, async () => {
        for (const spec of SPECS[task]) {
          const payload = parsePayload({ task, spec, width, height, seconds: 2, framesPerSecond: 12, text: 'Subió 40 % en 2024, luego bajó y después volvió.' });
          const draw = await TEMPLATES[task]({ payload, palette: paletteFor('blueprint'), frameCount: 24 });
          const ctx = createCanvas(width, height).getContext('2d');
          for (const frame of [0, 6, 23]) {
            ctx.save();
            draw({ ctx, width, height, t: frame / 12, frame, duration: 2 });
            ctx.restore();
          }
          const centre = ctx.getImageData(width / 2, height / 2, 1, 1).data;
          assert.equal(centre[3], 255);
        }
      });
    }
  }

  it('counts a stat up from its number and keeps prefix and suffix', () => {
    assert.deepEqual(parseStat('$1.5M'), { prefix: '$', number: 1.5, decimals: 1, suffix: 'M' });
    assert.deepEqual(parseStat('73%'), { prefix: '', number: 73, decimals: 0, suffix: '%' });
    assert.equal(parseStat('mucho').number, null);
  });

  it('fills chart data from the scene text when the spec has none', () => {
    const data = diagramDataOf({}, 'Subió 40 % y luego 25 %.');
    assert.deepEqual(data.values, [40, 25]);
    assert.equal(data.unit, '%');
  });
});

describe('bullets title and the brand logo', () => {
  it('stops the top title before the top-right logo corner', () => {
    for (const [width, height] of [[1280, 720], [1080, 1920], [1080, 1080]]) {
      const margin = Math.min(width, height) * 0.09;
      const right = margin + topTitleMaxWidth(width, margin);
      assert.ok(right <= width * 0.82 + 0.001, `${width}x${height} title reaches ${right}`);
    }
  });
});
