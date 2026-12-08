import {
  buildTimeline,
  captionCues,
  captionsToSrt,
  timelineLengthMs,
  trackCaptions,
  wordsFromCharacters,
  wordsFromSubtitles,
  wordsSpreadOver,
} from './captions';

describe('captions', () => {
  it('groups ElevenLabs characters into words and drops break markup', () => {
    const text = 'Hola <break time="1.0s" /> mundo';
    const characters = [...text];
    const starts = characters.map((_, index) => index * 0.1);
    const ends = characters.map((_, index) => index * 0.1 + 0.1);
    const words = wordsFromCharacters(characters, starts, ends);
    expect(words.map(word => word.text)).toEqual(['Hola', 'mundo']);
    expect(words[0]).toEqual({ text: 'Hola', startMs: 0, endMs: 400 });
  });

  it('shares an edge-tts cue among its words by length', () => {
    const vtt =
      'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nab abcd ab\n\n00:00:01.500 --> 00:00:02.000\nfin';
    const words = wordsFromSubtitles(vtt);
    expect(words.map(word => word.text)).toEqual(['ab', 'abcd', 'ab', 'fin']);
    expect(words[1]).toEqual({ text: 'abcd', startMs: 250, endMs: 750 });
    expect(words[3].startMs).toBe(1500);
  });

  it('reads SRT cues with commas', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\nHola\n';
    expect(wordsFromSubtitles(srt)).toEqual([
      { text: 'Hola', startMs: 1000, endMs: 2000 },
    ]);
  });

  it('lays blocks back to back with gaps and estimates missing takes', () => {
    const timeline = buildTimeline(
      [{ id: 'a' }, { id: 'b' }],
      new Map([['a', { id: 't1', durationMs: 1000 }]]),
      200,
      () => 500,
    );
    expect(timeline).toEqual([
      { blockId: 'a', startMs: 0, durationMs: 1000, takeId: 't1' },
      { blockId: 'b', startMs: 1200, durationMs: 500, takeId: null },
    ]);
    expect(timelineLengthMs(timeline)).toBe(1700);
  });

  it('moves take words to their block start', () => {
    const timeline = buildTimeline(
      [{ id: 'a' }, { id: 'b' }],
      new Map([
        ['a', { id: 't1', durationMs: 1000 }],
        ['b', { id: 't2', durationMs: 1000 }],
      ]),
      0,
      () => 0,
    );
    const words = trackCaptions(
      timeline,
      new Map([
        ['t1', [{ text: 'uno', startMs: 0, endMs: 400 }]],
        ['t2', [{ text: 'dos', startMs: 100, endMs: 500 }]],
      ]),
    );
    expect(words).toEqual([
      { text: 'uno', startMs: 0, endMs: 400 },
      { text: 'dos', startMs: 1100, endMs: 1500 },
    ]);
  });

  it('cuts cues at sentence ends and writes SRT', () => {
    const words = ['Hola.', 'Esto', 'sigue'].map((text, index) => ({
      text,
      startMs: index * 500,
      endMs: index * 500 + 400,
    }));
    expect(captionCues(words).map(cue => cue.text)).toEqual([
      'Hola.',
      'Esto sigue',
    ]);
    expect(captionsToSrt(words)).toContain(
      '2\n00:00:00,500 --> 00:00:01,400\nEsto sigue',
    );
  });
});

describe('cues the user edited', () => {
  it('keeps each edited SRT cue whole, however long', () => {
    const srt =
      '1\n00:00:08,000 --> 00:00:12,000\nJuega gratis en uxcupar.com\n\n' +
      '2\n00:00:12,000 --> 00:00:13,000\nYa\n';
    const words = wordsFromSubtitles(srt, true);
    const ends = words.filter(word => word.cueEnd).map(word => word.text);
    expect(ends).toEqual(['uxcupar.com', 'Ya']);
    expect(captionsToSrt(words)).toBe(
      '1\n00:00:08,000 --> 00:00:12,000\nJuega gratis en uxcupar.com\n\n' +
        '2\n00:00:12,000 --> 00:00:13,000\nYa\n\n',
    );
  });

  it('estimates word timings over a take when the engine reports none', () => {
    const words = wordsSpreadOver('Juega gratis en uxcupar', 2000);

    expect(words.map(word => word.text)).toEqual([
      'Juega',
      'gratis',
      'en',
      'uxcupar',
    ]);
    expect(words[0]).toMatchObject({ startMs: 0, endMs: 500 });
    expect(words.at(-1)?.endMs).toBe(2000);
    expect(captionCues(words)).toHaveLength(1);
  });
});

describe('voice sentence timings', () => {
  it('ends a word where an overlapping next sentence begins', () => {
    const words = wordsFromSubtitles(
      '1\n00:00:00,100 --> 00:00:03,762\nno sabes cómo\n\n2\n00:00:03,712 --> 00:00:05,425\nSoy Chispa.\n',
    );
    words.slice(1).forEach((word, index) => {
      expect(word.startMs).toBeGreaterThanOrEqual(words[index].endMs);
    });
    expect(words[2]).toMatchObject({ text: 'cómo', endMs: 3712 });
  });

  it('keeps the last word of a sentence with its cue', () => {
    const text =
      'Uxid investiga escribe el guion pone la voz y arma las escenas por ti.';
    const words = text.split(' ').map((token, index) => ({
      text: token,
      startMs: index * 200,
      endMs: index * 200 + 180,
    }));
    const cues = captionCues(words);
    expect(cues.map(cue => cue.text)).toEqual([
      'Uxid investiga escribe el guion pone la',
      'voz y arma las escenas por ti.',
    ]);
    const orphan = 'la voz y arma las escenas por ti.'
      .split(' ')
      .map((token, index) => ({
        text: token,
        startMs: index * 200,
        endMs: index * 200 + 180,
      }));
    expect(captionCues(orphan)).toHaveLength(1);
  });
});
