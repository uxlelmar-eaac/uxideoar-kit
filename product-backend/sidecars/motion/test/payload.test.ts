import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PayloadError, parsePayload, specNumbers, specTexts } from '../src/payload.ts';

const valid = { task: 'motion-graphics', width: 1281, height: 720, seconds: 4.2, framesPerSecond: 30, text: ' Hola ', spec: { layout: 'title' } };

describe('parsePayload', () => {
  it('keeps the scene fields and evens the frame size for x264', () => {
    const payload = parsePayload(valid);
    assert.equal(payload.width, 1280);
    assert.equal(payload.height, 720);
    assert.equal(payload.text, 'Hola');
    assert.equal(payload.image, null);
    assert.equal(payload.audio, null);
  });

  it('refuses unknown tasks and out of range sizes', () => {
    assert.throws(() => parsePayload({ ...valid, task: 'text-to-video' }), PayloadError);
    assert.throws(() => parsePayload({ ...valid, width: 10 }), PayloadError);
    assert.throws(() => parsePayload({ ...valid, seconds: 500 }), PayloadError);
  });

  it('decodes media and checks its mime type', () => {
    const data = Buffer.from('RIFF').toString('base64');
    const payload = parsePayload({ ...valid, audio: { data, mimeType: 'audio/wav', seconds: 3 } });
    assert.equal(payload.audio?.seconds, 3);
    assert.throws(() => parsePayload({ ...valid, image: { data, mimeType: 'text/html' } }), PayloadError);
  });

  it('reads loose spec arrays defensively', () => {
    assert.deepEqual(specTexts({ bullets: ['a', 3, ' b ', ''] }, 'bullets'), ['a', 'b']);
    assert.deepEqual(specNumbers({ values: [1, 'x', Number.NaN, 2] }, 'values'), [1, 2]);
  });
});
