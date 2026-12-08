import {
  assertAdjustments,
  assertCloneSampleSeconds,
  assertPreviewText,
  DEFAULT_PREVIEW_TEXT,
  isNarrationVoiceRef,
  libraryVoiceId,
  libraryVoiceRef,
  rescaleSubtitleTimes,
  voiceAdjustFilter,
  VoiceProfileRuleError,
} from './voice-profile';

const ID = '0b9c2a64-1f7e-4d55-9a1c-3c1f6c0e8a11';

describe('voice profile rules', () => {
  it('reads library references and accepts catalog voices', () => {
    expect(libraryVoiceId(libraryVoiceRef(ID))).toBe(ID);
    expect(libraryVoiceId('lib:../../etc')).toBeNull();
    expect(libraryVoiceId('es-MX-DaliaNeural')).toBeNull();
    expect(isNarrationVoiceRef('es-MX-DaliaNeural')).toBe(true);
    expect(isNarrationVoiceRef(libraryVoiceRef(ID))).toBe(true);
    expect(isNarrationVoiceRef('xx-Fake')).toBe(false);
  });

  it('keeps adjustments in range and fills the missing ones', () => {
    expect(assertAdjustments({ pitchSemitones: -3.456 })).toEqual({
      pitchSemitones: -3.46,
      speed: 1,
      timbreSemitones: 0,
    });
    expect(() => assertAdjustments({ speed: 3 })).toThrow(
      VoiceProfileRuleError,
    );
    expect(() => assertAdjustments({ pitchSemitones: 13 })).toThrow(/grave/);
    expect(() => assertAdjustments({ timbreSemitones: Number.NaN })).toThrow(
      VoiceProfileRuleError,
    );
  });

  it('builds no filter for neutral settings and a formant aware one otherwise', () => {
    const neutral = { pitchSemitones: 0, speed: 1, timbreSemitones: 0 };
    expect(voiceAdjustFilter(neutral, 24000, true)).toBeNull();
    expect(
      voiceAdjustFilter({ ...neutral, pitchSemitones: -12 }, 24000, true),
    ).toBe('rubberband=pitch=0.5:tempo=1:formant=preserved:pitchq=quality');
    const timbre = voiceAdjustFilter(
      { pitchSemitones: 0, speed: 1.2, timbreSemitones: 12 / 2 },
      24000,
      true,
    );
    expect(timbre).toMatch(
      /^asetrate=33941,aresample=24000,rubberband=pitch=0\.707107:tempo=0\.848528/,
    );
  });

  it('falls back to resampling and atempo without Rubber Band', () => {
    expect(
      voiceAdjustFilter(
        { pitchSemitones: 12, speed: 1, timbreSemitones: 0 },
        24000,
        false,
      ),
    ).toBe('asetrate=48000,aresample=24000,atempo=0.5');
    expect(
      voiceAdjustFilter(
        { pitchSemitones: 0, speed: 0.5, timbreSemitones: -6 },
        24000,
        false,
      ),
    ).toMatch(/^asetrate=16971,aresample=24000,atempo=0\.707107$/);
    expect(
      voiceAdjustFilter(
        { pitchSemitones: 12, speed: 0.5, timbreSemitones: 0 },
        24000,
        false,
      ),
    ).toBe('asetrate=48000,aresample=24000,atempo=0.5,atempo=0.5');
  });

  it('checks preview text, sample length and rescales subtitles', () => {
    expect(assertPreviewText('  ')).toBe(DEFAULT_PREVIEW_TEXT);
    expect(() => assertPreviewText('x'.repeat(301))).toThrow(
      VoiceProfileRuleError,
    );
    expect(() => assertCloneSampleSeconds(2.5)).toThrow(/al menos 4 s/);
    expect(rescaleSubtitleTimes('00:00:01.500 --> 00:00:03.000', 1.5)).toBe(
      '00:00:01.000 --> 00:00:02.000',
    );
  });
});
