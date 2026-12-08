import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EMAIL_VERIFICATION_CODE_REGEX,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_POLICY_RULES,
  STRONG_PASSWORD_REGEX,
  isStrongPassword,
  isValidEmailVerificationCode,
  validatePassword,
  validatePasswordChange,
} from './password-policy';

describe('isStrongPassword', () => {
  it('acepta la contraseña mínima válida (12 caracteres, 4 clases)', () => {
    expect(isStrongPassword('Abcdefgh1!jk')).toBe(true);
  });

  it.each([
    ['sin mayúscula', 'abcdefgh1!jk'],
    ['sin minúscula', 'ABCDEFGH1!JK'],
    ['sin dígito', 'Abcdefghi!jk'],
    ['sin símbolo', 'Abcdefgh123k'],
  ])('rechaza %s', (_label, value) => {
    expect(isStrongPassword(value)).toBe(false);
  });

  it('rechaza 11 caracteres y acepta 12', () => {
    expect(isStrongPassword('Abcdefg1!jk')).toBe(false);
    expect(isStrongPassword('Abcdefgh1!jk')).toBe(true);
  });

  it('acepta 128 y rechaza 129', () => {
    expect(isStrongPassword(`Ab1!${'a'.repeat(124)}`)).toBe(true);
    expect(isStrongPassword(`Ab1!${'a'.repeat(125)}`)).toBe(false);
  });

  it('rechaza espacios al principio o al final', () => {
    expect(isStrongPassword(' Abcdefgh1!jk')).toBe(false);
    expect(isStrongPassword('Abcdefgh1!jk ')).toBe(false);
  });

  it('permite espacios interiores', () => {
    expect(isStrongPassword('Ab1! frase larga')).toBe(true);
  });

  it.each(['', undefined, null, 12345678])('rechaza el valor %p sin lanzar', value => {
    expect(isStrongPassword(value as unknown as string)).toBe(false);
  });

  it('la regex no es global (sin efecto lastIndex entre llamadas)', () => {
    expect(STRONG_PASSWORD_REGEX.global).toBe(false);
    expect(STRONG_PASSWORD_REGEX.test('Abcdefgh1!jk')).toBe(true);
    expect(STRONG_PASSWORD_REGEX.test('Abcdefgh1!jk')).toBe(true);
  });
});

const BACKEND_POLICY = path.resolve(
  __dirname,
  '../../../../uxideoar-backend/src/common/domain/password-policy.ts',
);

// CI clona solo este repo: la comparación corre donde ambos repos conviven.
describe.skipIf(!existsSync(BACKEND_POLICY))('espejo exacto de la política del backend', () => {
  // Si el backend endurece la política y el front no, el usuario recibe un 400
  // sin feedback previo; si la relaja el front, el formulario miente.
  // Collection runs this body even when skipped, so the read waits for beforeAll.
  let backendSource = '';
  beforeAll(() => {
    backendSource = readFileSync(BACKEND_POLICY, 'utf8');
  });

  it('usa exactamente la misma regex de complejidad', () => {
    const match = backendSource.match(/export const STRONG_PASSWORD_REGEX =\s*(\/[^\n]*\/);/);
    expect(match?.[1]).toBe(STRONG_PASSWORD_REGEX.toString());
  });

  it('usa los mismos límites de longitud', () => {
    expect(backendSource).toContain(`export const MIN_PASSWORD_LENGTH = ${MIN_PASSWORD_LENGTH}`);
    expect(backendSource).toContain(`export const MAX_PASSWORD_LENGTH = ${MAX_PASSWORD_LENGTH}`);
  });

  it('muestra el mismo mensaje que devuelve el backend', () => {
    expect(backendSource).toContain(PASSWORD_POLICY_MESSAGE);
  });
});

describe('validatePassword', () => {
  it('devuelve null si la contraseña es válida', () => {
    expect(validatePassword('Abcdefgh1!jk')).toBeNull();
  });

  it('devuelve el mensaje de política si no lo es', () => {
    expect(validatePassword('corta')).toBe(PASSWORD_POLICY_MESSAGE);
  });
});

describe('validatePasswordChange', () => {
  it('acepta nueva y confirmación coincidentes y válidas', () => {
    expect(
      validatePasswordChange({
        newPassword: 'Abcdefgh1!jk',
        confirmNewPassword: 'Abcdefgh1!jk',
      }),
    ).toBeNull();
  });

  it('la falta de coincidencia se reporta ANTES que la fortaleza', () => {
    expect(
      validatePasswordChange({
        newPassword: 'debil',
        confirmNewPassword: 'otra',
      }),
    ).toBe('Las contraseñas no coinciden.');
  });

  it('coincidentes pero débiles devuelve el mensaje de política', () => {
    expect(
      validatePasswordChange({
        newPassword: 'debil',
        confirmNewPassword: 'debil',
      }),
    ).toBe(PASSWORD_POLICY_MESSAGE);
  });

  it('la lista de reglas cubre las seis condiciones que valida la regex', () => {
    expect(PASSWORD_POLICY_RULES).toHaveLength(6);
    expect(PASSWORD_POLICY_RULES.join(' ')).toContain('12');
    expect(PASSWORD_POLICY_RULES.join(' ')).toContain('128');
  });
});

describe('código de verificación de email', () => {
  it.each(['000000', '123456', '999999'])('acepta %s', code => {
    expect(isValidEmailVerificationCode(code)).toBe(true);
  });

  it.each(['12345', '1234567', '12345a', ' 123456', '123456 ', '', '12 456'])(
    'rechaza %p',
    code => {
      expect(isValidEmailVerificationCode(code)).toBe(false);
    },
  );

  it.each([null, undefined, 123456])('rechaza el no-string %p', code => {
    expect(isValidEmailVerificationCode(code as unknown as string)).toBe(false);
  });

  it('la regex está anclada y no es global', () => {
    expect(EMAIL_VERIFICATION_CODE_REGEX.source).toBe('^\\d{6}$');
    expect(EMAIL_VERIFICATION_CODE_REGEX.global).toBe(false);
  });
});
