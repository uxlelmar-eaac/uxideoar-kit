import {
  citationsIn,
  creativeContext,
  guidanceLines,
  sourcesBlock,
  stripCitations,
} from './creative-guidance';
import {
  findVideoTemplate,
  templatesForVertical,
  VIDEO_TEMPLATES,
} from './video-templates';
import { isVerticalId, verticalOf, VERTICALS } from './verticals';

describe('creative guidance', () => {
  it('falls back to the general vertical for unknown ids', () => {
    expect(verticalOf('nope').id).toBe('general');
    expect(isVerticalId('educacion')).toBe(true);
    expect(isVerticalId('x')).toBe(false);
  });

  it('writes audience, structure, pacing and CTA from vertical and template', () => {
    const lines = guidanceLines(
      creativeContext({
        verticalId: 'educacion',
        template: findVideoTemplate('clase-5-min'),
      }),
    );
    expect(lines).toContain('estudiantes');
    expect(lines).toContain('objetivo, conceptos clave');
    expect(lines).toContain('un párrafo por escena, de unas 30 palabras');
    expect(lines).toContain('Deja una pregunta');
  });

  it('uses the vertical structure and CTA without a template', () => {
    const lines = guidanceLines(creativeContext({ verticalId: 'marketing' }));
    expect(lines).toContain('problema del cliente');
    expect(lines).toContain('probar o comprar');
  });

  it('orders templates by the vertical recommendation and filters the rest', () => {
    for (const vertical of VERTICALS) {
      const ids = templatesForVertical(
        vertical.id,
        vertical.recommendedTemplates,
      ).map(t => t.id);
      expect(ids[0]).toBe(vertical.recommendedTemplates[0]);
      expect(ids.every(id => VIDEO_TEMPLATES.some(t => t.id === id))).toBe(
        true,
      );
    }
  });

  it('numbers sources, finds the cited ones and strips the marks for narration', () => {
    const sources = [
      { title: 'Manual', url: null, text: 'El magma sube.' },
      { title: 'Web', url: 'https://ejemplo.mx', text: 'La lava se enfría.' },
    ];
    expect(sourcesBlock(sources)).toContain('[2] Web (https://ejemplo.mx)');
    const script = 'El magma sube [1]. Luego se enfría [2]. Nada más [7].';
    expect(citationsIn(script, sources)).toEqual([
      { n: 1, title: 'Manual', url: null },
      { n: 2, title: 'Web', url: 'https://ejemplo.mx' },
    ]);
    expect(stripCitations(script)).toBe(
      'El magma sube. Luego se enfría. Nada más.',
    );
    expect(stripCitations('Dato [1, 2] final')).toBe('Dato final');
  });
});
