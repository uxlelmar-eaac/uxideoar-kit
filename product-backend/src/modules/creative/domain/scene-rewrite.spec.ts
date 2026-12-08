import {
  buildSceneRewritePrompt,
  cleanSceneReply,
  MAX_SCENE_CHARS,
} from './scene-rewrite';

describe('scene rewrite', () => {
  it('shows the neighbours and the request', () => {
    const prompt = buildSceneRewritePrompt({
      topic: 'Volcanes',
      scenes: ['Uno.', 'Dos.', 'Tres.'],
      index: 1,
      instruction: 'Más corta',
    });
    expect(prompt.user).toContain('Escena anterior: Uno.');
    expect(prompt.user).toContain('Escena a reescribir (2 de 3): Dos.');
    expect(prompt.user).toContain('Escena siguiente: Tres.');
    expect(prompt.user).toContain('Pedido: Más corta');
  });

  it('marks the first and last scene', () => {
    expect(
      buildSceneRewritePrompt({ topic: 't', scenes: ['a'], index: 0 }).user,
    ).toContain('primera escena');
    expect(
      buildSceneRewritePrompt({ topic: 't', scenes: ['a'], index: 0 }).user,
    ).toContain('última escena');
  });

  it('cleans quotes, labels and length', () => {
    expect(cleanSceneReply('Escena 2: "Hola mundo."')).toBe('Hola mundo.');
    expect(cleanSceneReply('   ')).toBeNull();
    expect(
      cleanSceneReply('Frase larga. '.repeat(100))!.length,
    ).toBeLessThanOrEqual(MAX_SCENE_CHARS);
  });
});
