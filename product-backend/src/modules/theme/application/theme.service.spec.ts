import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { THEME_PRIMITIVE_KEYS } from '../domain/theme-primitives';
import { ThemeService } from './theme.service';

/**
 * Doble mínimo de PrismaService: solo el modelo `userThemeConfig`. La
 * sanitización es la lógica bajo prueba; la persistencia es irrelevante y el
 * cliente real de Prisma no se puede instanciar sin `prisma generate`.
 */
function makePrisma() {
  const upsert = jest.fn((args: { create: { overrides: unknown } }) =>
    Promise.resolve({
      overrides: args.create.overrides,
    }),
  );
  const findUnique = jest.fn().mockResolvedValue(null);
  return {
    double: {
      userThemeConfig: { upsert, findUnique },
    } as unknown as PrismaService,
    upsert,
    findUnique,
  };
}

/** Lo que realmente se persistió en la última llamada a `upsert`. */
function persistedOverrides(upsert: jest.Mock): Record<string, string> {
  const calls = upsert.mock.calls as unknown[][];
  const args = calls.at(-1)?.[0] as {
    create: { overrides: Record<string, string> };
    update: { overrides: Record<string, string> };
  };
  expect(args.create.overrides).toEqual(args.update.overrides);
  return args.create.overrides;
}

describe('ThemeService — sanitización de overrides', () => {
  it('conserva los primitivos de la lista blanca con hex válido', async () => {
    const { double, upsert } = makePrisma();
    await new ThemeService(double).updateMyTheme(1, {
      '--color-brand': '#1e3a5f',
      '--color-on-brand': '#FFFFFF',
    });

    expect(persistedOverrides(upsert)).toEqual({
      '--color-brand': '#1e3a5f',
      '--color-on-brand': '#ffffff',
    });
  });

  it('acepta los 20 primitivos declarados', async () => {
    const { double, upsert } = makePrisma();
    const all = Object.fromEntries(THEME_PRIMITIVE_KEYS.map(k => [k, '#abc']));
    await new ThemeService(double).updateMyTheme(1, all);

    expect(Object.keys(persistedOverrides(upsert))).toHaveLength(20);
  });

  it('descarta cualquier clave que no sea un primitivo conocido', async () => {
    const { double, upsert } = makePrisma();
    await new ThemeService(double).updateMyTheme(1, {
      '--color-brand': '#123456',
      '--color-inventado': '#123456',
      background: '#123456',
      '--color-ink; display': '#123456',
      __proto__: '#123456',
      constructor: '#123456',
    });

    expect(persistedOverrides(upsert)).toEqual({ '--color-brand': '#123456' });
  });

  it('descarta valores que no son hex válidos (defensa contra inyección de CSS)', async () => {
    const { double, upsert } = makePrisma();
    await new ThemeService(double).updateMyTheme(1, {
      '--color-brand': 'red',
      '--color-ink': '#fff;position:fixed;top:0',
      '--color-depth': 'url(https://evil.io/pixel.png)',
      '--color-tone': 'expression(alert(1))',
      '--color-canvas': '#12345',
      '--color-surface': '</style><script>alert(1)</script>',
      '--color-edge': '#ffffff',
    });

    expect(persistedOverrides(upsert)).toEqual({ '--color-edge': '#ffffff' });
  });

  it('descarta valores que no son strings (números, objetos, null, arrays)', async () => {
    const { double, upsert } = makePrisma();
    await new ThemeService(double).updateMyTheme(1, {
      '--color-brand': 0xffffff,
      '--color-ink': { toString: () => '#ffffff' },
      '--color-depth': null,
      '--color-tone': ['#ffffff'],
      '--color-canvas': true,
    });

    expect(persistedOverrides(upsert)).toEqual({});
  });

  it('recorta espacios y normaliza a minúsculas antes de guardar', async () => {
    const { double, upsert } = makePrisma();
    await new ThemeService(double).updateMyTheme(1, {
      '--color-brand': '  #AABBCC  ',
    });

    expect(persistedOverrides(upsert)).toEqual({ '--color-brand': '#aabbcc' });
  });

  it('un payload vacío o no-objeto no revienta y guarda {}', async () => {
    const { double, upsert } = makePrisma();
    const service = new ThemeService(double);

    await service.updateMyTheme(1, {});
    expect(persistedOverrides(upsert)).toEqual({});

    await service.updateMyTheme(1, null as unknown as Record<string, unknown>);
    expect(persistedOverrides(upsert)).toEqual({});
  });

  it('itera sobre la lista blanca, no sobre las claves del cliente', async () => {
    // Un payload gigante de claves arbitrarias no debe traducirse en trabajo ni
    // en escrituras: solo se leen las 20 claves conocidas.
    const { double, upsert } = makePrisma();
    const flood = Object.fromEntries(
      Array.from({ length: 5000 }, (_, i) => [`--color-x${i}`, '#ffffff']),
    );
    await new ThemeService(double).updateMyTheme(1, flood);

    expect(persistedOverrides(upsert)).toEqual({});
  });
});

describe('ThemeService — lectura', () => {
  it('devuelve {} cuando el usuario no tiene configuración', async () => {
    const { double } = makePrisma();
    await expect(new ThemeService(double).getMyTheme(1)).resolves.toEqual({
      overrides: {},
    });
  });

  it('filtra valores no-string de un JSON heredado en base de datos', async () => {
    const { double, findUnique } = makePrisma();
    findUnique.mockResolvedValue({
      overrides: { '--color-brand': '#123456', '--color-ink': 42, x: null },
    });

    await expect(new ThemeService(double).getMyTheme(1)).resolves.toEqual({
      overrides: { '--color-brand': '#123456' },
    });
  });

  it('reset borra todos los overrides', async () => {
    const { double, upsert } = makePrisma();
    await expect(new ThemeService(double).resetMyTheme(1)).resolves.toEqual({
      overrides: {},
    });
    expect(persistedOverrides(upsert)).toEqual({});
  });
});
