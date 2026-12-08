import {
  MAX_DURATION_SECONDS,
  MIN_DURATION_SECONDS,
  ScriptDraftRuleViolationError,
  assertScriptDraftRequest,
  buildScriptPrompt,
  countWords,
  describeScriptDraft,
  normalizeScriptDraft,
  parseAngles,
  targetWordCount,
} from './script-draft';

describe('assertScriptDraftRequest', () => {
  it('applies defaults and trims the topic', () => {
    expect(assertScriptDraftRequest({ topic: '  energía solar  ' })).toEqual({
      topic: 'energía solar',
      tone: 'didactico',
      durationSeconds: 45,
    });
  });

  it('rejects a topic that is too short or too long', () => {
    expect(() => assertScriptDraftRequest({ topic: ' a ' })).toThrow(
      ScriptDraftRuleViolationError,
    );
    expect(() => assertScriptDraftRequest({ topic: 'x'.repeat(401) })).toThrow(
      /400 caracteres/,
    );
  });

  it('rejects an unknown tone and a duration out of range', () => {
    expect(() =>
      assertScriptDraftRequest({ topic: 'sol', tone: 'dramatico' as never }),
    ).toThrow(/Tono desconocido/);
    expect(() =>
      assertScriptDraftRequest({ topic: 'sol', durationSeconds: 5 }),
    ).toThrow(new RegExp(`${MIN_DURATION_SECONDS}`));
    expect(() =>
      assertScriptDraftRequest({ topic: 'promo', durationSeconds: 10 }),
    ).not.toThrow();
    expect(() =>
      assertScriptDraftRequest({ topic: 'sol', durationSeconds: 600 }),
    ).toThrow(new RegExp(`${MAX_DURATION_SECONDS}`));
  });
});

describe('targetWordCount', () => {
  it('follows narration speed: 150 words per minute', () => {
    expect(targetWordCount(60)).toBe(150);
    expect(targetWordCount(30)).toBe(75);
    expect(targetWordCount(1)).toBe(10);
  });
});

describe('buildScriptPrompt', () => {
  it('carries the topic, the duration and the tone instruction', () => {
    const prompt = buildScriptPrompt({
      topic: 'reciclar en casa',
      tone: 'cercano',
      durationSeconds: 60,
    });
    expect(prompt.user).toContain('Tema: reciclar en casa');
    expect(prompt.user).toContain('60 segundos');
    expect(prompt.user).toContain('150 palabras');
    expect(prompt.user).toContain('segunda persona');
    expect(prompt.system).toContain('sin markdown');
  });

  it('hands the chosen research to the model instead of a new one', () => {
    const prompt = buildScriptPrompt({
      ...assertScriptDraftRequest({ topic: 'agua', research: '  # Fuentes\nDato: 70 %  ' }),
    });
    expect(prompt.user).toContain('Investigación de referencia');
    expect(prompt.user).toContain('Dato: 70 %');
  });

  it('rejects research longer than the budget', () => {
    expect(() =>
      assertScriptDraftRequest({ topic: 'agua', research: 'x'.repeat(12_001) }),
    ).toThrow('investigación');
  });
});

describe('normalizeScriptDraft', () => {
  it('strips fences, headings, bold and bullets', () => {
    const raw =
      '```text\n# Guion\n\n**Hola** a todos.\n\n- Primer punto\n1. Segundo punto\n```';
    // Cada punto de lista queda como párrafo propio: el video lee una idea por cuadro.
    expect(normalizeScriptDraft(raw)).toBe(
      'Hola a todos.\n\nPrimer punto\n\nSegundo punto',
    );
  });

  it('joins wrapped lines inside a paragraph', () => {
    expect(
      normalizeScriptDraft(
        'Una frase que\nsigue en otra línea.\n\nOtro párrafo.',
      ),
    ).toBe('Una frase que sigue en otra línea.\n\nOtro párrafo.');
  });

  it('rejects an answer that is only decoration', () => {
    expect(() => normalizeScriptDraft('```\n```\n\n# \n')).toThrow(
      /respuesta vacía/,
    );
  });

  it('cuts on a sentence boundary when the script is too long', () => {
    const long = `${'Frase completa. '.repeat(2000)}`;
    const result = normalizeScriptDraft(long);
    expect(result.length).toBeLessThanOrEqual(20_000);
    expect(result.endsWith('.')).toBe(true);
  });
});

describe('describeScriptDraft', () => {
  it('counts words and estimates the narration length', () => {
    const draft = describeScriptDraft('uno dos tres cuatro cinco', 'directo');
    expect(draft.wordCount).toBe(5);
    expect(draft.estimatedSeconds).toBe(2);
    expect(countWords('  uno   dos ')).toBe(2);
  });
});

describe('parseAngles', () => {
  it('keeps three hooks and drops numbering', () => {
    expect(parseAngles('1. Uno\n2. Dos\n- Tres\nCuatro')).toEqual(['Uno', 'Dos', 'Tres']);
  });

  it('rejects fewer than three lines', () => {
    expect(() => parseAngles('Solo uno\nY dos')).toThrow(/tres ángulos/);
  });
});
