import {
  DEFAULT_ROOT_SEED_NAME,
  isStrongRootSeedPassword,
  isValidRootSeedEmail,
  readRootSeedEnv,
} from './root-seed.rules';

describe('root-seed.rules', () => {
  describe('isValidRootSeedEmail', () => {
    it.each(['root@empresa.com', 'a.b+c@sub.dominio.es', 'x@y.z'])(
      'acepta %s',
      email => expect(isValidRootSeedEmail(email)).toBe(true),
    );

    it.each([
      ['sin arroba', 'rootempresa.com'],
      ['sin dominio', 'root@'],
      ['sin TLD', 'root@empresa'],
      ['dos arrobas', 'a@b@c.com'],
      ['con espacio', 'root @empresa.com'],
      ['vacío', ''],
    ])('rechaza %s', (_label, email) =>
      expect(isValidRootSeedEmail(email)).toBe(false),
    );
  });

  describe('isStrongRootSeedPassword', () => {
    it('acepta una contraseña con las cuatro clases y 8+ caracteres', () => {
      expect(isStrongRootSeedPassword('Abcdef1!')).toBe(true);
    });

    it.each([
      ['sin mayúscula', 'abcdef1!'],
      ['sin minúscula', 'ABCDEF1!'],
      ['sin dígito', 'Abcdefg!'],
      ['sin símbolo', 'Abcdef12'],
      ['demasiado corta', 'Abc1!de'],
      ['vacía', ''],
    ])('rechaza %s', (_label, password) =>
      expect(isStrongRootSeedPassword(password)).toBe(false),
    );

    it('acepta también las contraseñas que cumplen la política general (12+)', () => {
      expect(isStrongRootSeedPassword('Abcdefgh1!jk')).toBe(true);
    });
  });

  describe('readRootSeedEnv', () => {
    let warn: jest.SpyInstance;
    beforeEach(() => {
      warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => warn.mockRestore());

    it('prefiere el prefijo vigente SUR_SEED_*', () => {
      expect(
        readRootSeedEnv('EMAIL', {
          SUR_SEED_EMAIL: 'nuevo@x.com',
          SUR_EMAIL: 'viejo@x.com',
        }),
      ).toBe('nuevo@x.com');
      expect(warn).not.toHaveBeenCalled();
    });

    it('ignora el prefijo retirado ROOT_SEED_*', () => {
      expect(
        readRootSeedEnv('EMAIL', { ROOT_SEED_EMAIL: 'retirado@x.com' }),
      ).toBeUndefined();
    });

    it('cae al prefijo deprecado SUR_* avisando por consola', () => {
      expect(readRootSeedEnv('EMAIL', { SUR_EMAIL: 'viejo@x.com' })).toBe(
        'viejo@x.com',
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('SUR_EMAIL está deprecada'),
      );
    });

    it('trata la cadena vacía como ausente en ambos prefijos', () => {
      expect(
        readRootSeedEnv('EMAIL', { SUR_SEED_EMAIL: '', SUR_EMAIL: 'x@y.z' }),
      ).toBe('x@y.z');
      expect(
        readRootSeedEnv('EMAIL', { SUR_SEED_EMAIL: '', SUR_EMAIL: '' }),
      ).toBe(undefined);
    });

    it('devuelve undefined si no hay ninguna de las dos', () => {
      expect(readRootSeedEnv('PASSWORD', {})).toBeUndefined();
    });

    it.each(['USERNAME', 'EMAIL', 'PASSWORD', 'NAME'] as const)(
      'soporta el sufijo %s',
      suffix => {
        expect(
          readRootSeedEnv(suffix, { [`SUR_SEED_${suffix}`]: 'valor' }),
        ).toBe('valor');
      },
    );
  });

  it('el nombre por defecto del ROOT es neutro (sin marca)', () => {
    expect(DEFAULT_ROOT_SEED_NAME).toBe('Root');
  });
});
