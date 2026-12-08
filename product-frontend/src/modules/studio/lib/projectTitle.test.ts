import { describe, expect, it } from 'vitest';
import { projectTitleFromBrief } from './projectTitle';

describe('projectTitleFromBrief', () => {
  it('keeps a short brief as is', () => {
    expect(projectTitleFromBrief('  Promo de uxcupar  ')).toBe('Promo de uxcupar');
  });

  it('keeps whole sentences instead of cutting a word in half', () => {
    const brief =
      'Promo de 10 segundos de uxcupar.com: el juego de las sillas ahora es en línea, gratis, sin descargas ni registro. No Cupar, no pasas.';
    expect(projectTitleFromBrief(brief)).toBe(
      'Promo de 10 segundos de uxcupar.com: el juego de las sillas ahora es en línea, gratis, sin descargas ni registro.',
    );
  });

  it('cuts a long single sentence at a word boundary with an ellipsis', () => {
    const title = projectTitleFromBrief('palabra '.repeat(30), 40);
    expect(title).toBe('palabra palabra palabra palabra palabra…');
    expect(title.length).toBeLessThanOrEqual(40);
  });
});
