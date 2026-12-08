import {
  assertStyleCardShape,
  StyleCardValidationError,
} from './style-card.validation';

describe('assertStyleCardShape', () => {
  it('accepts a minimal valid card with English stage fields', () => {
    const card = assertStyleCardShape({
      id: 'mi-estilo',
      title: 'Mi estilo',
      description: 'Descripcion suficientemente larga',
      skill: 'mi-estilo',
      icon: 'claqueta',
      defaults: {
        preferredFormatId: 'youtube',
        defaultTone: 'didactico',
        defaultLookId: 'plano',
        voiceRecommended: true,
      },
      stages: [
        { name: 'Script', readyKey: 'script.md', phase: 'script' },
        { name: 'Video', readyKey: 'out/final.mp4', phase: 'video' },
      ],
      scriptSystemExtra: 'extra',
    });
    expect(card.stages).toHaveLength(2);
    expect(card.stages?.[0].readyKey).toBe('script.md');
  });

  it('keeps known default scene kinds once and rejects unknown ones', () => {
    const base = {
      id: 'con-escenas',
      title: 'Con escenas',
      description: 'Descripcion suficientemente larga',
      stages: [{ name: 'Video', readyKey: 'out/final.mp4', phase: 'video' }],
    };
    const card = assertStyleCardShape({
      ...base,
      defaults: { defaultSceneKinds: ['diagram', 'whiteboard', 'diagram'] },
    });
    expect(card.defaults.defaultSceneKinds).toEqual(['diagram', 'whiteboard']);
    expect(() =>
      assertStyleCardShape({ ...base, defaults: { defaultSceneKinds: ['hologram'] } }),
    ).toThrow(StyleCardValidationError);
  });

  it('accepts legacy Spanish stage keys and normalizes them', () => {
    const card = assertStyleCardShape({
      id: 'legacy-style',
      title: 'Legacy',
      description: 'Descripcion suficientemente larga',
      skill: 'legacy-style',
      icon: 'claqueta',
      defaults: {
        preferredFormatId: 'youtube',
        defaultTone: 'didactico',
        defaultLookId: 'plano',
        voiceRecommended: true,
      },
      etapas: [
        {
          ['nombre']: 'Guion',
          ['listoKey']: 'script.md',
          ['fase']: 'guion',
        },
        {
          ['nombre']: 'Video',
          ['listoKey']: 'out/final.mp4',
          ['fase']: 'video',
        },
      ],
      scriptSystemExtra: 'extra',
    });
    expect(card.stages?.[0]).toMatchObject({
      name: 'Guion',
      readyKey: 'script.md',
      phase: 'script',
    });
  });

  it('keeps a known default visual style and rejects an unknown one', () => {
    const cardWith = (defaultVisualStyleId: string) => ({
      id: 'con-estilo',
      title: 'Con estilo',
      description: 'Descripcion suficientemente larga',
      skill: 'con-estilo',
      icon: 'claqueta',
      defaults: {
        preferredFormatId: 'youtube',
        defaultTone: 'didactico',
        defaultLookId: 'plano',
        voiceRecommended: true,
        defaultVisualStyleId,
      },
      stages: [{ name: 'Video', readyKey: 'out/final.mp4', phase: 'video' }],
      scriptSystemExtra: 'extra',
    });
    expect(assertStyleCardShape(cardWith('blueprint')).defaults.defaultVisualStyleId).toBe(
      'blueprint',
    );
    expect(() => assertStyleCardShape(cardWith('sepia'))).toThrow(StyleCardValidationError);
  });

  it('rejects draft video readyKey', () => {
    expect(() =>
      assertStyleCardShape({
        id: 'bad-video',
        title: 'Bad',
        description: 'Descripcion suficientemente larga',
        skill: 'bad-video',
        icon: 'claqueta',
        defaults: {
          preferredFormatId: 'youtube',
          defaultTone: 'didactico',
          defaultLookId: 'plano',
          voiceRecommended: true,
        },
        stages: [
          { name: 'Video', readyKey: 'out/borrador.mp4', phase: 'video' },
        ],
        scriptSystemExtra: 'extra',
      }),
    ).toThrow(StyleCardValidationError);
  });
});
