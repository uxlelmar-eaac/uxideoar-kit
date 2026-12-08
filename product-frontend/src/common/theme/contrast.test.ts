import { describe, expect, it } from 'vitest';
import {
  bestOnColor,
  contrastRatio,
  hexToRgb,
  relativeLuminance,
  wcagLevel,
} from './contrast';
import { DEFAULT_PALETTE } from './primitives';
import { auditPalette, mixHex } from './theme-audit';

describe('default palette contrast (G8)', () => {
  it.each(auditPalette(DEFAULT_PALETTE).filter((check) => check.real).map((check) => [check.label, check]))(
    'real pair "%s" reaches AA (4.5:1)',
    (_label, check) => {
      expect(check.ratio).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('nominal on-color pairs reach AA too', () => {
    const nominalBelowAa = auditPalette(DEFAULT_PALETTE).filter(
      (check) => !check.real && (check.ratio ?? 0) < 4.5,
    );
    expect(nominalBelowAa).toEqual([]);
  });

  it('brand used directly as text on ink would fail: --text-brand exists for that', () => {
    expect(contrastRatio(DEFAULT_PALETTE['--color-brand'], DEFAULT_PALETTE['--color-ink'])).toBeLessThan(4.5);
  });
});

describe('mixHex (srgb color-mix)', () => {
  it('matches color-mix weights', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#4c3fd9', '#ffffff', 0.55)).toBe('#9d95ea');
    expect(mixHex('#ff0000', '#0000ff', 1)).toBe('#ff0000');
  });

  it('returns null for an invalid color', () => {
    expect(mixHex('nope', '#ffffff', 0.5)).toBeNull();
  });
});

describe('hexToRgb', () => {
  it.each([
    ['#000000', [0, 0, 0]],
    ['#ffffff', [255, 255, 255]],
    ['#ff0000', [255, 0, 0]],
    ['#1e3a5f', [30, 58, 95]],
  ])('convierte %s', (hex, expected) => {
    expect(hexToRgb(hex)).toEqual(expected);
  });

  it('expande la forma corta #abc a #aabbcc', () => {
    expect(hexToRgb('#abc')).toEqual(hexToRgb('#aabbcc'));
    expect(hexToRgb('#abc')).toEqual([0xaa, 0xbb, 0xcc]);
  });

  it.each(['#fff', '#FFF', 'fff', 'FFF'])(
    'acepta %s con o sin almohadilla y en cualquier caja',
    hex => {
      expect(hexToRgb(hex)).toEqual([255, 255, 255]);
    },
  );

  it('ignora espacios alrededor', () => {
    expect(hexToRgb('  #ffffff  ')).toEqual([255, 255, 255]);
  });

  it.each(['', '#', '#ff', '#ffff', '#fffff', '#ggg', 'rgb(0,0,0)', 'red'])(
    'devuelve null para el valor inválido %p',
    hex => {
      expect(hexToRgb(hex)).toBeNull();
    },
  );
});

describe('relativeLuminance (WCAG 2.1)', () => {
  it('el negro tiene luminancia 0 y el blanco 1', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
  });

  it('usa el tramo lineal por debajo del umbral 0.03928', () => {
    // #0a0a0a → 10/255 ≈ 0.0392 < 0.03928 ⇒ rama lineal (s / 12.92).
    expect(relativeLuminance('#0a0a0a')).toBeCloseTo(10 / 255 / 12.92, 10);
  });

  it('coincide con los valores conocidos de los primarios sRGB', () => {
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance('#00ff00')).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance('#0000ff')).toBeCloseTo(0.0722, 4);
  });

  it('el gris medio #808080 tiene luminancia ≈ 0.2159', () => {
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 4);
  });

  it('es monótona: más claro ⇒ más luminancia', () => {
    const ramp = ['#000000', '#404040', '#808080', '#c0c0c0', '#ffffff'];
    const values = ramp.map(h => relativeLuminance(h) as number);
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(values[i - 1]);
    }
  });

  it('devuelve null si el color es inválido', () => {
    expect(relativeLuminance('no-es-un-color')).toBeNull();
  });
});

describe('contrastRatio', () => {
  it('negro sobre blanco = 21:1 (el máximo posible)', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 10);
  });

  it('un color contra sí mismo = 1:1', () => {
    for (const hex of ['#000000', '#ffffff', '#b87333', '#1e3a5f']) {
      expect(contrastRatio(hex, hex)).toBeCloseTo(1, 10);
    }
  });

  it('es simétrico: da igual cuál es texto y cuál fondo', () => {
    expect(contrastRatio('#1e3a5f', '#ffffff')).toBe(
      contrastRatio('#ffffff', '#1e3a5f'),
    );
  });

  it('valores conocidos: #808080 sobre blanco ≈ 3.95:1', () => {
    expect(contrastRatio('#808080', '#ffffff')).toBeCloseTo(3.95, 2);
  });

  it('valores conocidos: #767676 sobre blanco ≈ 4.54:1 (el mínimo AA clásico)', () => {
    const ratio = contrastRatio('#767676', '#ffffff') as number;
    expect(ratio).toBeCloseTo(4.54, 2);
    expect(wcagLevel(ratio)).toBe('AA');
  });

  it('siempre cae en el rango 1..21', () => {
    const colors = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#808080'];
    for (const fg of colors) {
      for (const bg of colors) {
        const ratio = contrastRatio(fg, bg) as number;
        expect(ratio).toBeGreaterThanOrEqual(1);
        expect(ratio).toBeLessThanOrEqual(21);
      }
    }
  });

  it('devuelve null si cualquiera de los dos colores es inválido', () => {
    expect(contrastRatio('nope', '#ffffff')).toBeNull();
    expect(contrastRatio('#ffffff', 'nope')).toBeNull();
    expect(contrastRatio('nope', 'nope')).toBeNull();
  });
});

describe('wcagLevel — umbrales de la norma', () => {
  it('AAA a partir de 7:1 exactamente', () => {
    expect(wcagLevel(7)).toBe('AAA');
    expect(wcagLevel(6.999)).toBe('AA');
    expect(wcagLevel(21)).toBe('AAA');
  });

  it('AA a partir de 4.5:1 exactamente', () => {
    expect(wcagLevel(4.5)).toBe('AA');
    expect(wcagLevel(4.499)).toBe('AA-large');
  });

  it('AA-large a partir de 3:1 exactamente', () => {
    expect(wcagLevel(3)).toBe('AA-large');
    expect(wcagLevel(2.999)).toBe('fail');
  });

  it('por debajo de 3:1 es fail', () => {
    expect(wcagLevel(1)).toBe('fail');
    expect(wcagLevel(2.5)).toBe('fail');
  });

  it('un ratio nulo (color inválido) es fail, no un aprobado silencioso', () => {
    expect(wcagLevel(null)).toBe('fail');
    expect(wcagLevel(contrastRatio('roto', '#fff'))).toBe('fail');
  });

  it('negro sobre blanco alcanza AAA', () => {
    expect(wcagLevel(contrastRatio('#000000', '#ffffff'))).toBe('AAA');
  });
});

describe('bestOnColor', () => {
  const ink = DEFAULT_PALETTE['--color-ink'];
  const edge = DEFAULT_PALETTE['--color-edge'];

  it('sobre un fondo claro elige el texto oscuro', () => {
    expect(bestOnColor('#ffffff')).toBe(ink);
    expect(bestOnColor('#f7f8fa')).toBe(ink);
  });

  it('sobre un fondo oscuro elige el texto claro', () => {
    expect(bestOnColor('#000000')).toBe(edge);
    expect(bestOnColor('#1e3a5f')).toBe(edge);
  });

  it('respeta el par claro/oscuro que se le pase', () => {
    expect(bestOnColor('#000000', '#eeeeee', '#111111')).toBe('#eeeeee');
  });

  it('la elección siempre maximiza el contraste', () => {
    for (const base of ['#ffffff', '#000000', '#b87333', '#7d8896', '#808080']) {
      const chosen = bestOnColor(base);
      const other = chosen === ink ? edge : ink;
      expect(contrastRatio(chosen, base) as number).toBeGreaterThanOrEqual(
        contrastRatio(other, base) as number,
      );
    }
  });

  it('con un fondo inválido devuelve el oscuro (empate a 0, sin lanzar)', () => {
    expect(bestOnColor('no-es-color')).toBe(ink);
  });
});
