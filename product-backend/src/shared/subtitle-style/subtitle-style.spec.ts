import {
  ACTIVE_MODES,
  MOTION_TYPES,
  SYSTEM_SUBTITLE_STYLES,
  assertSubtitleStyle,
  buildAss,
  captionStyleV1ToV2,
  createFontResolver,
  cuesFromSrt,
  defaultSubtitleStyle,
  parseSubtitleStyle,
  shiftCues,
  spreadWords,
  styleIdForCue,
  subtitleStyleKey,
  subtitleStyleSchema,
  timedWordsOf,
  type SubtitleCue,
  type SubtitleStyleInput,
} from './index';

const canvas = { width: 1080, height: 1920 };
const resolveFont = createFontResolver();
const cues: SubtitleCue[] = [
  {
    startMs: 0,
    endMs: 2000,
    text: 'Hola mundo de videos',
    words: [
      { text: 'Hola', startMs: 0, endMs: 400 },
      { text: 'mundo', startMs: 450, endMs: 900 },
      { text: 'de', startMs: 950, endMs: 1100 },
      { text: 'videos', startMs: 1150, endMs: 1900 },
    ],
  },
  { startMs: 2000, endMs: 3500, text: 'Segunda frase', words: null },
];
const ass = (input: SubtitleStyleInput, extra: Partial<Parameters<typeof buildAss>[0]> = {}) =>
  buildAss({
    canvas,
    cues,
    styles: { main: subtitleStyleSchema.parse(input) },
    mainStyleId: 'main',
    resolveFont,
    ...extra,
  });
const dialogues = (text: string) => text.split('\n').filter(line => line.startsWith('Dialogue:'));

describe('subtitle-style schema', () => {
  it('fills every group with defaults and keeps version 2', () => {
    const style = defaultSubtitleStyle();
    expect(style.version).toBe(2);
    expect(style.text.font).toEqual({ source: 'catalog', id: 'dejavu' });
    expect(style.position.anchor).toBe('bottom-center');
  });

  it('converts a v1 caption style with the same look', () => {
    const v2 = captionStyleV1ToV2({
      font: 'mono',
      position: 'top',
      box: true,
      highlight: true,
      highlightColor: '#ff0000',
      uppercase: true,
      burn: false,
    });
    expect(v2.text.font.id).toBe('jetbrains-mono');
    expect(v2.position.anchor).toBe('top-center');
    expect(v2.box.mode).toBe('line');
    expect(v2.active).toMatchObject({ mode: 'color', color: '#ff0000' });
    expect(v2.text.textCase).toBe('upper');
    expect(v2.burn).toBe(false);
    expect(parseSubtitleStyle({ font: 'sans', sizeScale: 1.2 })?.text.sizeScale).toBe(1.2);
  });

  it('rejects malformed styles strictly and reads them as null leniently', () => {
    expect(() => assertSubtitleStyle({ fill: { color: 'red' } })).toThrow(
      'El estilo de subtítulos',
    );
    expect(parseSubtitleStyle({ fill: { color: 'red' } })).toBeNull();
    expect(parseSubtitleStyle(null)).toBeNull();
  });

  it('gives equal looks the same key', () => {
    expect(subtitleStyleKey(defaultSubtitleStyle())).toBe(
      subtitleStyleKey(subtitleStyleSchema.parse({ burn: true })),
    );
  });

  it('has the ten system styles of the plan', () => {
    expect(SYSTEM_SUBTITLE_STYLES.map(style => style.key)).toEqual([
      'clasico',
      'con-caja',
      'editorial',
      'karaoke',
      'redes',
      'pill',
      'minimo',
      'maquina-de-escribir',
      'papel',
      'mono',
    ]);
  });
});

describe('subtitle-style cues', () => {
  it('reads SubRip cues and spreads words by length', () => {
    const parsed = cuesFromSrt(
      '1\n00:00:01,000 --> 00:00:02,000\n{\\an8}Hola <b>mundo</b>\n\n2\n00:00:02,000 --> 00:00:03,500\nOtra\n',
    );
    expect(parsed).toEqual([
      { startMs: 1000, endMs: 2000, text: 'Hola mundo' },
      { startMs: 2000, endMs: 3500, text: 'Otra' },
    ]);
    const words = spreadWords(parsed[0]);
    expect(words[0].startMs).toBe(1000);
    expect(words[1].endMs).toBe(2000);
  });

  it('keeps narration timings only while the words still match', () => {
    expect(timedWordsOf(cues[0])[1]).toEqual({ text: 'mundo', startMs: 450, endMs: 900 });
    expect(timedWordsOf({ ...cues[0], text: 'Hola mundo' })[1].endMs).toBe(2000);
  });

  it('cuts and moves cues for a clip range and an intro', () => {
    const moved = shiftCues(cues, { startMs: 1000, endMs: 3000 }, 500);
    expect(moved[0]).toMatchObject({ startMs: 500, endMs: 1500 });
    expect(moved[1]).toMatchObject({ startMs: 1500, endMs: 2500 });
    expect(moved[0].words?.map(word => word.text)).toEqual(['de', 'videos']);
  });
});

describe('subtitle-style ass generator', () => {
  it('sizes the script to the frame and names the catalog face', () => {
    const text = ass({ text: { font: { source: 'catalog', id: 'montserrat' }, weight: 900 } });
    expect(text).toContain('PlayResX: 1080');
    expect(text).toContain('PlayResY: 1920');
    expect(text).toMatch(/Style: S0,Montserrat Black,54,/);
    expect(dialogues(text).length).toBeGreaterThanOrEqual(2);
  });

  it.each(MOTION_TYPES.filter(type => type !== 'none'))('writes the %s enter animation', type => {
    const text = ass({ enter: { type, durationMs: 300 } });
    const first = dialogues(text)[0];
    const expected: Record<string, RegExp> = {
      fade: /\\fad\(300,0\)/,
      pop: /\\fscx50\\fscy50\\t\(0,210,/,
      zoom: /\\fscx0\\fscy0\\t\(0,300,/,
      bounce: /\\fscx80\\fscy130/,
      'slide-up': /\\move\(540,\d+,540,\d+,0,300\)/,
      'slide-down': /\\move\(/,
      'slide-left': /\\move\(/,
      'slide-right': /\\move\(/,
      blur: /\\blur12\\t\(0,300,\\blur0\)/,
      typewriter: /\\1a&HFF&\\2a&HFF&\\3a&HFF&\\4a&HFF&\\t\(\d+,\d+,\\1a&H00&/,
      wave: /\\t\(0,150,\\fscx110\\fscy135\)/,
      spin: /\\frz90\\t\(0,300,\\frz0\)/,
    };
    expect(first).toMatch(expected[type]);
  });

  it('writes a letter-by-letter typewriter as one span per letter', () => {
    const first = dialogues(
      ass({ enter: { type: 'typewriter', unit: 'letter', staggerMs: 50 } }),
    )[0];
    expect(first).toContain('}H{');
    expect(first).toContain('\\t(50,51,');
  });

  it.each(ACTIVE_MODES.filter(mode => mode !== 'none'))('writes the %s active word', mode => {
    const text = ass({ active: { mode, color: '#ff0000', boxColor: '#00ff00' } });
    const expected: Record<string, RegExp> = {
      color: /\\t\(450,530,\\1c&H0000FF&\)/,
      'color-scale': /\\1c&H0000FF&\\fscx115\\fscy115/,
      pill: /^Dialogue: 2,.*\\p1/m,
      karaoke: /\\kf\d+/,
      spoken: /\\1a&HFF&\\2a&HFF&\\3a&HFF&\\4a&HFF&\\t\(450,/,
      underline: /\\u1/,
    };
    expect(text).toMatch(expected[mode]);
  });

  it('draws pill boxes on a layer under the text, one event per word', () => {
    const lines = dialogues(ass({ active: { mode: 'pill' } }));
    const pills = lines.filter(line => line.startsWith('Dialogue: 2,'));
    expect(pills).toHaveLength(6);
    expect(pills[0]).toMatch(/\\p1.*m \d+ 0 .* b /);
  });

  it('chunks one word at a time and in groups', () => {
    expect(dialogues(ass({ chunking: { mode: 'word' } })).length).toBe(6);
    expect(dialogues(ass({ chunking: { mode: 'count', count: 2 } })).length).toBe(3);
  });

  it('marks emphasised words with their colour, scale and face', () => {
    const text = ass(
      {
        emphasis: { enabled: true, color: '#22c55e', scale: 1.2, weight: 900 },
        text: { font: { source: 'catalog', id: 'inter' } },
      },
      { emphasis: { 0: [1] } },
    );
    expect(text).toContain('\\fnInter Black\\b900\\fs54\\1c&H5EC522&\\fscx120\\fscy120');
  });

  it('draws line and block boxes as shapes under the text', () => {
    const twoLines = { chunking: { maxCharsPerLine: 10 } } as const;
    const line = dialogues(ass({ ...twoLines, box: { mode: 'line' } })).filter(text =>
      text.startsWith('Dialogue: 0,'),
    );
    const block = dialogues(ass({ ...twoLines, box: { mode: 'block' } })).filter(text =>
      text.startsWith('Dialogue: 0,'),
    );
    expect(line.length).toBeGreaterThan(block.length);
    expect(block[0]).toMatch(/\\an7\\pos\(\d+,\d+\).*\\p1/);
    expect(ass({ box: { mode: 'line' } })).toMatch(/Style: S0,.*,1,[\d.]+,0,2,/);
  });

  it('puts the blurred shadow on its own layer', () => {
    const lines = dialogues(ass({ shadow: { opacity: 0.8, blur: 3 } }));
    expect(lines[0]).toMatch(/^Dialogue: 1,.*\\blur3/);
    expect(lines[0]).toContain('\\1a&HFE&');
  });

  it('uses another style for a range of cues and skips cues that do not burn', () => {
    const styles = {
      main: defaultSubtitleStyle(),
      other: subtitleStyleSchema.parse({ text: { font: { source: 'catalog', id: 'anton' } } }),
    };
    const text = buildAss({
      canvas,
      cues,
      styles,
      mainStyleId: 'main',
      ranges: [{ fromCue: 1, toCue: 1, styleId: 'other' }],
      resolveFont,
    });
    expect(text).toMatch(/Style: S1,Anton,/);
    expect(styleIdForCue(1, 'main', [{ fromCue: 1, toCue: 1, styleId: 'other' }])).toBe('other');
    const silent = buildAss({
      canvas,
      cues,
      styles: { main: subtitleStyleSchema.parse({ burn: false }) },
      mainStyleId: 'main',
      resolveFont,
    });
    expect(dialogues(silent)).toHaveLength(0);
  });

  it('falls back to DejaVu Sans for a missing user font', () => {
    expect(ass({ text: { font: { source: 'user', id: 'Missing' } } })).toMatch(
      /Style: S0,DejaVu Sans,/,
    );
    const withUser = createFontResolver({
      userFonts: [{ id: 'f1', family: 'Mi Letra', weight: 400, italic: false }],
      kitFontFamily: 'Mi Letra',
    });
    expect(withUser({ source: 'kit', id: 'kit' }, 700, false)).toMatchObject({
      family: 'Mi Letra',
      source: 'user',
      file: 'f1',
    });
  });

  it('asks libass for the weight of the uploaded file, not a plain regular', () => {
    const onlyBold = createFontResolver({
      userFonts: [{ id: 'q7', family: 'Quicksand', weight: 700, italic: false }],
    });
    const bold = ass(
      { text: { font: { source: 'user', id: 'Quicksand' }, weight: 400 } },
      { resolveFont: onlyBold },
    );
    expect(bold).toMatch(/Style: S0,Quicksand,\d+,[^,]+,[^,]+,[^,]+,[^,]+,1,/);
    expect(bold).toContain('\\fnQuicksand\\b1\\fs');
    const onlyLight = createFontResolver({
      userFonts: [{ id: 'q3', family: 'Quicksand', weight: 300, italic: false }],
    });
    expect(
      ass({ text: { font: { source: 'user', id: 'Quicksand' } } }, { resolveFont: onlyLight }),
    ).toContain('\\fnQuicksand\\b300\\fs');
  });

  it('keeps every system style valid and drawable', () => {
    for (const system of SYSTEM_SUBTITLE_STYLES) {
      const text = buildAss({
        canvas,
        cues,
        styles: { s: system.style },
        mainStyleId: 's',
        resolveFont,
      });
      expect(dialogues(text).length).toBeGreaterThan(0);
    }
  });
});
