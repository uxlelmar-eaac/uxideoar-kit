import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_PALETTE,
  PRIMITIVES,
  PRIMITIVE_KEYS,
  PRIMITIVE_PAIRS,
  sanitizeOverrides,
} from './primitives';

describe('catálogo de primitivos', () => {
  it('declara 10 pares = 20 primitivos', () => {
    expect(PRIMITIVE_PAIRS).toHaveLength(10);
    expect(PRIMITIVES).toHaveLength(20);
    expect(PRIMITIVE_KEYS).toHaveLength(20);
  });

  it('no hay claves duplicadas', () => {
    expect(new Set(PRIMITIVE_KEYS).size).toBe(20);
  });

  it('cada par tiene una base y su on-color correspondiente', () => {
    for (const pair of PRIMITIVE_PAIRS) {
      expect(pair.on.key).toBe(pair.base.key.replace('--color-', '--color-on-'));
    }
  });

  it('todos los defaults son hex de 6 dígitos', () => {
    for (const primitive of PRIMITIVES) {
      expect(primitive.default).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('todos tienen etiqueta y pista para el editor', () => {
    for (const primitive of PRIMITIVES) {
      expect(primitive.label.length).toBeGreaterThan(0);
      expect(primitive.hint.length).toBeGreaterThan(0);
    }
  });

  it('DEFAULT_PALETTE cubre exactamente las 20 claves', () => {
    expect(Object.keys(DEFAULT_PALETTE).sort()).toEqual([...PRIMITIVE_KEYS].sort());
  });

  it('la paleta por defecto sobrevive intacta a la sanitización', () => {
    expect(sanitizeOverrides(DEFAULT_PALETTE)).toEqual(DEFAULT_PALETTE);
  });
});

describe('sanitizeOverrides — lista blanca de claves', () => {
  it('conserva las claves de primitivo con hex válido', () => {
    expect(
      sanitizeOverrides({
        '--color-brand': '#123456',
        '--color-on-brand': '#fff',
      }),
    ).toEqual({ '--color-brand': '#123456', '--color-on-brand': '#fff' });
  });

  it('acepta las 20 claves de la lista blanca y solo esas', () => {
    const all = Object.fromEntries(PRIMITIVE_KEYS.map(k => [k, '#abc']));
    expect(Object.keys(sanitizeOverrides(all))).toHaveLength(20);
  });

  it.each([
    '--color-inventado',
    '--color-primary',
    'background',
    'color',
    '--COLOR-BRAND',
    '--color-brand ',
    ' --color-brand',
  ])('descarta la clave desconocida %p', key => {
    expect(sanitizeOverrides({ [key]: '#123456' })).toEqual({});
  });

  it('descarta claves de prototipo sin contaminarlo', () => {
    const result = sanitizeOverrides(
      JSON.parse('{"__proto__":{"polluted":true},"constructor":"#ffffff"}'),
    );
    expect(result).toEqual({});
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('un payload enorme de claves arbitrarias produce {}', () => {
    const flood = Object.fromEntries(
      Array.from({ length: 2000 }, (_, i) => [`--color-x${i}`, '#ffffff']),
    );
    expect(sanitizeOverrides(flood)).toEqual({});
  });
});

describe('sanitizeOverrides — validación de valores hex', () => {
  it.each(['#fff', '#FFF', '#ffffff', '#FFFFFF', '#1a2B3c'])(
    'acepta el hex %s',
    value => {
      expect(sanitizeOverrides({ '--color-brand': value })).toEqual({
        '--color-brand': value.toLowerCase(),
      });
    },
  );

  it('normaliza a minúsculas y recorta espacios', () => {
    expect(sanitizeOverrides({ '--color-brand': '  #AABBCC  ' })).toEqual({
      '--color-brand': '#aabbcc',
    });
  });

  it.each([
    ['sin almohadilla', 'ffffff'],
    ['4 dígitos', '#ffff'],
    ['5 dígitos', '#fffff'],
    ['7 dígitos', '#fffffff'],
    ['8 dígitos con alfa', '#ffffffff'],
    ['carácter no hex', '#gggggg'],
    ['nombre de color', 'red'],
    ['rgb()', 'rgb(255,0,0)'],
    ['vacío', ''],
  ])('descarta el valor inválido (%s)', (_label, value) => {
    expect(sanitizeOverrides({ '--color-brand': value })).toEqual({});
  });

  it.each([
    ['inyección de propiedad', '#fff;color:red'],
    ['cierre de bloque', '#fff}body{display:none}'],
    ['url()', 'url(https://evil.io/x)'],
    ['expression()', 'expression(alert(1))'],
    ['var() encadenada', 'var(--color-ink)'],
    ['cierre de style', '</style><script>alert(1)</script>'],
    ['comentario CSS', '#fff/*'],
    ['salto de línea', '#fff\n;'],
  ])('bloquea la inyección de CSS: %s', (_label, value) => {
    expect(sanitizeOverrides({ '--color-brand': value })).toEqual({});
  });

  it.each([42, null, undefined, true, {}, ['#ffffff'], () => '#ffffff'])(
    'descarta el valor no-string %p',
    value => {
      expect(sanitizeOverrides({ '--color-brand': value })).toEqual({});
    },
  );

  it('un valor inválido no arrastra a los válidos del mismo payload', () => {
    expect(
      sanitizeOverrides({
        '--color-brand': 'red',
        '--color-ink': '#111111',
      }),
    ).toEqual({ '--color-ink': '#111111' });
  });
});

describe('sanitizeOverrides — entradas degeneradas', () => {
  it.each([null, undefined, 'texto', 42, true])(
    'devuelve {} para %p sin lanzar',
    raw => {
      expect(sanitizeOverrides(raw)).toEqual({});
    },
  );

  it('devuelve {} para un objeto vacío y para un array', () => {
    expect(sanitizeOverrides({})).toEqual({});
    expect(sanitizeOverrides([])).toEqual({});
  });

  it('no muta la entrada', () => {
    const raw = { '--color-brand': '  #AABBCC  ' };
    sanitizeOverrides(raw);
    expect(raw).toEqual({ '--color-brand': '  #AABBCC  ' });
  });

  it('es idempotente', () => {
    const once = sanitizeOverrides({ '--color-brand': '#AABBCC' });
    expect(sanitizeOverrides(once)).toEqual(once);
  });
});

const PRIMITIVES_CSS = path.resolve(__dirname, '../styles/tokens/primitives.css');
const BACKEND_THEME_PRIMITIVES = path.resolve(
  __dirname,
  '../../../../uxideoar-backend/src/modules/theme/domain/theme-primitives.ts',
);

function readCssPrimitives(): Record<string, string> {
  const source = readFileSync(PRIMITIVES_CSS, 'utf8');
  const declarations = source.matchAll(/(--color-[a-z-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g);
  return Object.fromEntries([...declarations].map(([, key, value]) => [key, value.toLowerCase()]));
}

describe('primitive parity: tokens/primitives.css matches DEFAULT_PALETTE', () => {
  it('declares exactly the 20 primitive keys', () => {
    expect(Object.keys(readCssPrimitives()).sort()).toEqual([...PRIMITIVE_KEYS].sort());
  });

  it('uses the same default value for every key', () => {
    expect(readCssPrimitives()).toEqual(DEFAULT_PALETTE);
  });
});

// CI clones only this repo: the backend comparison runs where both repos live side by side.
describe.skipIf(!existsSync(BACKEND_THEME_PRIMITIVES))('primitive parity with the backend keys', () => {
  let backendSource = '';
  beforeAll(() => {
    backendSource = readFileSync(BACKEND_THEME_PRIMITIVES, 'utf8');
  });

  it('accepts exactly the same 20 keys', () => {
    const block = backendSource.match(/THEME_PRIMITIVE_KEYS = \[([\s\S]*?)\] as const/)?.[1] ?? '';
    const backendKeys = [...block.matchAll(/'(--color-[a-z-]+)'/g)].map(([, key]) => key);
    expect(backendKeys.sort()).toEqual([...PRIMITIVE_KEYS].sort());
  });
});
