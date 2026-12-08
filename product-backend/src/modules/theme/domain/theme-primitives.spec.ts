import { HEX_COLOR_REGEX, THEME_PRIMITIVE_KEYS } from './theme-primitives';

describe('theme-primitives', () => {
  describe('THEME_PRIMITIVE_KEYS', () => {
    it('declara exactamente 20 primitivos (10 base + 10 on-color)', () => {
      expect(THEME_PRIMITIVE_KEYS).toHaveLength(20);
    });

    it('no tiene claves duplicadas', () => {
      expect(new Set(THEME_PRIMITIVE_KEYS).size).toBe(
        THEME_PRIMITIVE_KEYS.length,
      );
    });

    it('todas las claves son custom properties CSS válidas', () => {
      for (const key of THEME_PRIMITIVE_KEYS) {
        expect(key).toMatch(/^--color-[a-z-]+$/);
      }
    });

    it('cada base tiene su on-color correspondiente y viceversa', () => {
      const bases = THEME_PRIMITIVE_KEYS.filter(
        k => !k.startsWith('--color-on-'),
      );
      const ons = THEME_PRIMITIVE_KEYS.filter(k => k.startsWith('--color-on-'));

      expect(bases).toHaveLength(10);
      expect(ons).toHaveLength(10);
      for (const base of bases) {
        expect(THEME_PRIMITIVE_KEYS).toContain(
          base.replace('--color-', '--color-on-'),
        );
      }
    });
  });

  describe('HEX_COLOR_REGEX', () => {
    it.each([
      '#fff',
      '#FFF',
      '#abc',
      '#000000',
      '#ffffff',
      '#1A2b3C',
      '#b87333',
    ])('acepta el hex válido %s', value => {
      expect(HEX_COLOR_REGEX.test(value)).toBe(true);
    });

    it.each([
      ['sin almohadilla', 'ffffff'],
      ['4 dígitos', '#ffff'],
      ['5 dígitos', '#fffff'],
      ['7 dígitos', '#fffffff'],
      ['carácter no hex', '#gggggg'],
      ['nombre de color', 'red'],
      ['función rgb', 'rgb(0,0,0)'],
      ['cadena vacía', ''],
      ['solo almohadilla', '#'],
    ])('rechaza %s', (_label, value) => {
      expect(HEX_COLOR_REGEX.test(value)).toBe(false);
    });

    it.each([
      ['inyección de propiedad', '#fff;color:red'],
      ['cierre de bloque', '#fff}body{display:none'],
      ['url()', 'url(https://evil.io/x.png)'],
      ['expresión CSS', 'expression(alert(1))'],
      ['var() encadenada', 'var(--color-ink)'],
      ['javascript:', 'javascript:alert(1)'],
      ['salto de línea', '#fff\n'],
      ['espacio final', '#fff '],
      ['comentario CSS', '#fff/*'],
    ])('bloquea la inyección de CSS: %s', (_label, value) => {
      expect(HEX_COLOR_REGEX.test(value)).toBe(false);
    });

    it('está anclada por ambos extremos (^ y $) y no es global', () => {
      expect(HEX_COLOR_REGEX.source.startsWith('^')).toBe(true);
      expect(HEX_COLOR_REGEX.source.endsWith('$')).toBe(true);
      expect(HEX_COLOR_REGEX.global).toBe(false);
    });
  });
});
