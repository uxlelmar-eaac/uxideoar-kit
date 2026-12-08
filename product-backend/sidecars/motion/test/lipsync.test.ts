import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cuesToVisemes, energyVisemes, mouthTrack, parseWav, smoothVisemes } from '../src/lipsync.ts';

/** 16-bit mono PCM WAV: silence, then a loud tone, then silence. */
export const toneWav = (sampleRate = 16000, seconds = 1.5): Buffer => {
  const frames = Math.round(sampleRate * seconds);
  const data = Buffer.alloc(frames * 2);
  for (let index = 0; index < frames; index += 1) {
    const t = index / sampleRate;
    const loud = t > 0.5 && t < 1 ? 0.8 : 0;
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 200 * t) * loud * 32767), index * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
};

describe('lip sync', () => {
  it('reads PCM WAV down to mono samples', () => {
    const audio = parseWav(toneWav());
    assert.equal(audio?.sampleRate, 16000);
    assert.equal(audio?.samples.length, 24000);
    assert.equal(parseWav(Buffer.from('not a wav file at all, clearly not one')), null);
  });

  it('opens the mouth only while the voice sounds', () => {
    const track = energyVisemes(parseWav(toneWav())!, 30, 45);
    assert.ok(track.slice(0, 14).every((shape) => shape === 'X'));
    assert.ok(track.slice(17, 29).every((shape) => shape !== 'X'));
    assert.ok(track.slice(32).every((shape) => shape === 'X'));
  });

  it('maps Rhubarb cues to frames and rests outside them', () => {
    const track = cuesToVisemes([{ start: 0, end: 0.1, value: 'D' }, { start: 0.1, end: 0.2, value: 'A' }], 10, 4);
    assert.deepEqual(track, ['D', 'A', 'X', 'X']);
  });

  it('holds short flickers on the previous shape', () => {
    assert.deepEqual(smoothVisemes(['X', 'X', 'C', 'X', 'X', 'D', 'D']), ['X', 'X', 'X', 'X', 'X', 'D', 'D']);
  });

  it('rests the whole clip without a voice', async () => {
    assert.deepEqual(await mouthTrack(null, 30, 3), ['X', 'X', 'X']);
  });
});
