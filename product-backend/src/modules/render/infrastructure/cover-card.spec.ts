import { captionAfterCover, coverHook } from './cover-card';

describe('coverHook', () => {
  it('keeps a short first question whole', () => {
    expect(
      coverHook(
        '¿Te acuerdas del juego de las sillas? Ahora es en línea y se llama uxcupar.',
      ),
    ).toBe('¿Te acuerdas del juego de las sillas?');
  });

  it('cuts a long sentence without a dangling preposition or an open question mark', () => {
    expect(
      coverHook(
        '¿Sabías que el juego de las sillas más famoso del mundo ahora se juega en línea?',
      ),
    ).toBe('Sabías que el juego');
  });

  it('does not end the cut on a dangling «no» after «y»', () => {
    expect(
      coverHook(
        '¿Tienes una idea y no sabes cómo volverla video? Soy Chispa y te presento a Uxid.',
      ),
    ).toBe('Tienes una idea');
  });

  it('keeps the old behaviour for plain text', () => {
    expect(coverHook('Hola mundo')).toBe('Hola mundo');
    expect(coverHook('   ')).toBe('Sin titulo');
  });
});

describe('captionAfterCover', () => {
  it('drops the hook the voice already read under the cover', () => {
    const hook = '¿Te acuerdas del juego de las sillas?';
    expect(captionAfterCover(hook, `${hook} Ahora es en línea.`)).toBe(
      'Ahora es en línea.',
    );
    expect(captionAfterCover(hook, hook)).toBe(hook);
    expect(captionAfterCover(hook, 'Otra cosa.')).toBe('Otra cosa.');
  });
});
