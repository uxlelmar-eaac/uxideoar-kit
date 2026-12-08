import {
  BCRYPT_ROUNDS,
  DECOY_PASSWORD_HASH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  STRONG_PASSWORD_REGEX,
  isStrongPassword,
  looksLikeBcryptHash,
} from './password-policy';

describe('password-policy', () => {
  describe('constantes', () => {
    it('usa coste bcrypt 12 (no debe bajarse sin decisión explícita)', () => {
      expect(BCRYPT_ROUNDS).toBe(12);
    });

    it('exige un mínimo de 12 caracteres y tope de 128', () => {
      expect(MIN_PASSWORD_LENGTH).toBe(12);
      expect(MAX_PASSWORD_LENGTH).toBe(128);
    });

    it('el hash señuelo es un bcrypt real del mismo coste (mitigación de timing)', () => {
      expect(looksLikeBcryptHash(DECOY_PASSWORD_HASH)).toBe(true);
      expect(DECOY_PASSWORD_HASH).toMatch(
        new RegExp(`^\\$2[aby]\\$${BCRYPT_ROUNDS}\\$`),
      );
    });
  });

  describe('isStrongPassword', () => {
    it('acepta una contraseña con las cuatro clases de caracteres y 12+ de largo', () => {
      expect(isStrongPassword('Abcdefgh1!jk')).toBe(true);
      expect('Abcdefgh1!jk'.length).toBe(MIN_PASSWORD_LENGTH);
    });

    it.each([
      ['sin mayúscula', 'abcdefgh1!jk'],
      ['sin minúscula', 'ABCDEFGH1!JK'],
      ['sin dígito', 'Abcdefghi!jk'],
      ['sin símbolo', 'Abcdefgh123k'],
    ])('rechaza %s', (_label, value) => {
      expect(isStrongPassword(value)).toBe(false);
    });

    it('rechaza una contraseña de 11 caracteres aunque cumpla la complejidad', () => {
      const eleven = 'Abcdefg1!jk';
      expect(eleven).toHaveLength(11);
      expect(isStrongPassword(eleven)).toBe(false);
    });

    it('acepta exactamente 128 caracteres y rechaza 129', () => {
      const filler = (n: number) => 'a'.repeat(n);
      const at128 = `Ab1!${filler(124)}`;
      const at129 = `Ab1!${filler(125)}`;
      expect(at128).toHaveLength(128);
      expect(at129).toHaveLength(129);
      expect(isStrongPassword(at128)).toBe(true);
      expect(isStrongPassword(at129)).toBe(false);
    });

    it('rechaza espacios al principio o al final (copia/pega accidental)', () => {
      expect(isStrongPassword(' Abcdefgh1!jk')).toBe(false);
      expect(isStrongPassword('Abcdefgh1!jk ')).toBe(false);
      expect(isStrongPassword('\tAbcdefgh1!jk')).toBe(false);
    });

    it('permite espacios interiores (passphrases)', () => {
      expect(isStrongPassword('Ab1! una frase larga')).toBe(true);
    });

    it('rechaza la cadena vacía y valores no string sin lanzar', () => {
      expect(isStrongPassword('')).toBe(false);
      expect(isStrongPassword(undefined as unknown as string)).toBe(false);
      expect(isStrongPassword(null as unknown as string)).toBe(false);
      expect(isStrongPassword(12345678 as unknown as string)).toBe(false);
    });

    it('la regex no tiene flag global (evita el bug de lastIndex entre llamadas)', () => {
      expect(STRONG_PASSWORD_REGEX.global).toBe(false);
      const value = 'Abcdefgh1!jk';
      expect(STRONG_PASSWORD_REGEX.test(value)).toBe(true);
      expect(STRONG_PASSWORD_REGEX.test(value)).toBe(true);
    });
  });

  describe('looksLikeBcryptHash', () => {
    it.each(['$2a$', '$2b$', '$2y$'])(
      'reconoce el prefijo %s con coste y 53 caracteres de salt+hash',
      prefix => {
        const hash = `${prefix}12$${'a'.repeat(53)}`;
        expect(hash).toHaveLength(60);
        expect(looksLikeBcryptHash(hash)).toBe(true);
      },
    );

    it('rechaza una contraseña en claro (aunque sea larga y fuerte)', () => {
      expect(looksLikeBcryptHash('Abcdefgh1!jk')).toBe(false);
      expect(looksLikeBcryptHash('A'.repeat(60))).toBe(false);
    });

    it('rechaza prefijos de otra familia ($2x$, $argon2, MD5-crypt)', () => {
      expect(looksLikeBcryptHash(`$2x$12$${'a'.repeat(53)}`)).toBe(false);
      expect(looksLikeBcryptHash(`$argon2id$v=19$${'a'.repeat(50)}`)).toBe(
        false,
      );
      expect(looksLikeBcryptHash(`$1$${'a'.repeat(56)}`)).toBe(false);
    });

    it('rechaza un hash truncado o con caracteres fuera del alfabeto bcrypt', () => {
      expect(looksLikeBcryptHash(`$2b$12$${'a'.repeat(52)}`)).toBe(false);
      expect(looksLikeBcryptHash(`$2b$12$${'a'.repeat(52)}+`)).toBe(false);
    });

    it('rechaza vacío/undefined sin lanzar', () => {
      expect(looksLikeBcryptHash('')).toBe(false);
      expect(looksLikeBcryptHash(undefined as unknown as string)).toBe(false);
    });
  });
});
