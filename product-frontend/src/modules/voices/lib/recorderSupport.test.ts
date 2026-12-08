import { describe, expect, it } from 'vitest';
import {
  formatClock,
  levelFromSamples,
  micAvailability,
  micErrorMessage,
  pickRecorderMime,
} from './recorderSupport';

describe('recorderSupport', () => {
  it('picks the container each browser records', () => {
    const chrome = (type: string) => type.startsWith('audio/webm');
    const firefox = (type: string) =>
      type.startsWith('audio/ogg') || type === 'audio/webm;codecs=opus';
    const safari = (type: string) => type.startsWith('audio/mp4');
    expect(pickRecorderMime(chrome)).toBe('audio/webm;codecs=opus');
    expect(pickRecorderMime(firefox)).toBe('audio/webm;codecs=opus');
    expect(pickRecorderMime(type => type.startsWith('audio/ogg'))).toBe('audio/ogg;codecs=opus');
    expect(pickRecorderMime(safari)).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(pickRecorderMime(() => false)).toBeUndefined();
    expect(pickRecorderMime(undefined)).toBeUndefined();
    expect(
      pickRecorderMime(() => {
        throw new Error('old browser');
      }),
    ).toBeUndefined();
  });

  it('tells an insecure page apart from a browser without a recorder', () => {
    expect(
      micAvailability({ isSecureContext: false, hasGetUserMedia: false, hasMediaRecorder: true }),
    ).toBe('insecure');
    expect(
      micAvailability({ isSecureContext: true, hasGetUserMedia: true, hasMediaRecorder: false }),
    ).toBe('unsupported');
    expect(
      micAvailability({ isSecureContext: true, hasGetUserMedia: true, hasMediaRecorder: true }),
    ).toBe('ok');
  });

  it('explains microphone errors in Spanish', () => {
    expect(micErrorMessage(new DOMException('x', 'NotAllowedError'))).toMatch(/permiso/);
    expect(micErrorMessage({ name: 'NotFoundError' })).toContain('ningún micrófono');
    expect(micErrorMessage({ name: 'NotReadableError' })).toMatch(/ocupado/);
    expect(micErrorMessage('boom')).toMatch(/No se pudo grabar/);
  });

  it('formats the clock and the level', () => {
    expect(formatClock(7.4)).toBe('0:07');
    expect(formatClock(20)).toBe('0:20');
    expect(formatClock(-1)).toBe('0:00');
    expect(levelFromSamples(new Uint8Array(64).fill(128))).toBe(0);
    expect(
      levelFromSamples(Uint8Array.from({ length: 64 }, (_, index) => (index % 2 ? 255 : 0))),
    ).toBe(1);
    expect(levelFromSamples([])).toBe(0);
  });
});
