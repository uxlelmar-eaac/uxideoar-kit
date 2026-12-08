import {
  assertCloneSamples,
  assertMusicRequest,
  assertNarrationText,
  assertVoiceDescription,
  audioAssetName,
  AudioGenerationRuleViolationError,
  parseCreatedVoiceId,
  parseDesignedVoiceId,
  parseVoiceList,
  assertSoundEffectPrompt,
  parseTimedSpeech,
  toCompositionPlan,
} from './audio-generation';

describe('audio generation rules', () => {
  it('trims narration text and rejects an empty one', () => {
    expect(assertNarrationText('  Hola  ')).toBe('Hola');
    expect(() => assertNarrationText('   ')).toThrow(AudioGenerationRuleViolationError);
  });

  it('turns music seconds into milliseconds inside the allowed range', () => {
    expect(assertMusicRequest('piano suave', 30)).toEqual({ prompt: 'piano suave', lengthMs: 30_000 });
    expect(() => assertMusicRequest('piano suave', 5)).toThrow(AudioGenerationRuleViolationError);
    expect(() => assertMusicRequest('piano suave', 600)).toThrow(AudioGenerationRuleViolationError);
  });

  it('asks for a voice description long enough to design from', () => {
    expect(() => assertVoiceDescription('voz grave')).toThrow(AudioGenerationRuleViolationError);
    expect(assertVoiceDescription('Voz grave y cálida de narrador de documentales')).toContain('narrador');
  });

  it('keeps between one and five distinct clone samples', () => {
    expect(assertCloneSamples([3, 3, 4])).toEqual([3, 4]);
    expect(() => assertCloneSamples([])).toThrow(AudioGenerationRuleViolationError);
    expect(() => assertCloneSamples([1, 2, 3, 4, 5, 6])).toThrow(AudioGenerationRuleViolationError);
  });

  it('reads voices and skips rows without an id', () => {
    expect(
      parseVoiceList({
        voices: [
          { voice_id: 'v1', name: 'Ana', category: 'cloned', preview_url: 'https://x/v1.mp3' },
          { name: 'sin id' },
        ],
      }),
    ).toEqual([{ id: 'v1', name: 'Ana', category: 'cloned', previewUrl: 'https://x/v1.mp3' }]);
    expect(parseVoiceList(null)).toEqual([]);
  });

  it('reads the designed and created voice ids', () => {
    expect(parseDesignedVoiceId({ previews: [{ generated_voice_id: 'g1' }] })).toBe('g1');
    expect(() => parseDesignedVoiceId({ previews: [] })).toThrow(AudioGenerationRuleViolationError);
    expect(parseCreatedVoiceId({ voice_id: 'v9' })).toBe('v9');
  });

  it('names generated clips with an ASCII slug', () => {
    expect(audioAssetName('musica', 'Piano cálido, lento')).toBe('musica-piano-calido-lento.mp3');
  });

  it('reads timed speech and refuses an answer without audio', () => {
    const speech = parseTimedSpeech({
      audio_base64: Buffer.from('mp3').toString('base64'),
      alignment: { characters: ['H', 'i'], character_start_times_seconds: [0, 0.1], character_end_times_seconds: [0.1, 0.2] },
    });
    expect(speech.bytes.toString()).toBe('mp3');
    expect(speech.characters).toEqual(['H', 'i']);
    expect(speech.endSeconds).toEqual([0.1, 0.2]);
    expect(() => parseTimedSpeech({ alignment: {} })).toThrow(AudioGenerationRuleViolationError);
  });

  it('turns a music plan into a composition plan without vocals when instrumental', () => {
    const plan = toCompositionPlan('lofi, warm piano', true, [{ label: 'Intro', style: 'soft', durationMs: 5000 }]);
    expect(plan.positive_global_styles).toEqual(['lofi', 'warm piano']);
    expect(plan.negative_global_styles).toContain('vocals');
    expect(plan.sections[0]).toEqual({
      section_name: 'Intro',
      positive_local_styles: ['soft'],
      negative_local_styles: [],
      duration_ms: 5000,
      lines: [],
    });
  });

  it('checks the sound effect description', () => {
    expect(assertSoundEffectPrompt(' whoosh ')).toBe('whoosh');
    expect(() => assertSoundEffectPrompt('a')).toThrow(AudioGenerationRuleViolationError);
  });
});
