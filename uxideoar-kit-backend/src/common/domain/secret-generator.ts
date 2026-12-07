import { randomBytes, randomInt } from 'node:crypto';

/**
 * Generación de secretos con CSPRNG (`node:crypto`). Todo secreto del Kit nace
 * aquí: JWT, AI_SECRET_KEY, contraseña de Postgres, contraseña del ROOT y
 * tokens de sidecars.
 */

const ROOT_PASSWORD_LENGTH = 20;
const ROOT_PASSWORD_SYMBOLS = '!@#$%^&*_-+=' as const;

/**
 * Regex canónica de `isStrongRootSeedPassword`
 * (uxideoar-backend/src/modules/seeds/domain/root-seed.rules.ts). El resultado
 * se valida contra ella para que el seed del backend la acepte siempre.
 */
const ROOT_PASSWORD_RULES =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/;

/** 64 caracteres hex por defecto (32 bytes): JWT, AI_SECRET_KEY, PG. */
export const generateHexSecret = (bytes = 32): string =>
  randomBytes(bytes).toString('hex');

/** 48 caracteres hex (24 bytes): cumple el mínimo de `>= 24` de los sidecars. */
export const generateSidecarToken = (): string =>
  randomBytes(24).toString('hex');

/**
 * Contraseña del ROOT sembrado: 20 caracteres con al menos una minúscula, una
 * mayúscula, un dígito y un símbolo del conjunto aceptado por la regex del
 * backend. Garantiza las clases por construcción y baraja con Fisher-Yates
 * (`randomInt`), luego se autovalida: si algún día cambiara la regex, falla
 * aquí y no en producción.
 */
export const generateStrongRootPassword = (): string => {
  const lowercase = 'abcdefghijkmnopqrstuvwxyz';
  const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = ROOT_PASSWORD_SYMBOLS;

  const pools = [lowercase, uppercase, digits, symbols];
  const chars: string[] = pools.map(pool => pick(pool));
  while (chars.length < ROOT_PASSWORD_LENGTH) {
    chars.push(pick(pools[randomInt(pools.length)]));
  }
  shuffle(chars);
  const password = chars.join('');
  if (!ROOT_PASSWORD_RULES.test(password)) {
    throw new Error('Generated root password failed the strength rules');
  }
  return password;
};

const pick = (pool: string): string => pool[randomInt(pool.length)];

const shuffle = (items: string[]): void => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
};
