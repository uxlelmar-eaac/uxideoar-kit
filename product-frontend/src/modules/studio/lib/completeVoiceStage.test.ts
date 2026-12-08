import { describe, expect, it } from 'vitest';
import { isNarrationAudioFile } from './completeVoiceStage';

describe('isNarrationAudioFile', () => {
  it('accepts audio mime and common extensions', () => {
    expect(
      isNarrationAudioFile(new File([], 'a.wav', { type: 'audio/wav' })),
    ).toBe(true);
    expect(
      isNarrationAudioFile(new File([], 'clip.m4a', { type: '' })),
    ).toBe(true);
    expect(
      isNarrationAudioFile(new File([], 'pic.png', { type: 'image/png' })),
    ).toBe(false);
  });
});
