/**
 * Arranque común de la suite e2e (`npm run test:e2e`).
 *
 * NO se ejecuta en `npm test`: la suite unitaria ignora `*.e2e-spec.ts`
 * (ver `testPathIgnorePatterns` en el bloque `jest` de package.json).
 *
 * REQUISITOS PARA QUE ESTA SUITE ARRANQUE
 * ---------------------------------------
 * 1. `npm run prisma:generate` — sin el cliente generado, `PrismaService` no se
 *    puede instanciar y el módulo raíz no levanta.
 * 2. Una base de datos PostgreSQL vacía y desechable, apuntada por
 *    `DATABASE_URL`. Dos formas:
 *
 *    a) Testcontainers (recomendado; no toca nada de la máquina):
 *         npm i -D testcontainers @testcontainers/postgresql
 *       y descomentar el bloque `globalSetup` de más abajo, moviéndolo a un
 *       fichero `test/global-setup.ts` referenciado desde `test/jest-e2e.json`:
 *
 *         import { PostgreSqlContainer } from '@testcontainers/postgresql';
 *         import { execSync } from 'child_process';
 *
 *         export default async function globalSetup() {
 *           const container = await new PostgreSqlContainer('postgres:16-alpine').start();
 *           process.env.DATABASE_URL = container.getConnectionUri();
 *           execSync('npx prisma migrate deploy', { stdio: 'inherit' });
 *           (globalThis as Record<string, unknown>).__PG_CONTAINER__ = container;
 *         }
 *
 *       (y el `globalTeardown` correspondiente con `container.stop()`).
 *
 *    b) Base de datos de test propia:
 *         DATABASE_URL=postgresql://user:pass@localhost:5432/app_test \
 *           npx prisma migrate deploy && npm run test:e2e
 *
 * 3. Los secretos JWT y el seed de ROOT. Se rellenan aquí con valores de test
 *    si no vienen del entorno, para que la suite sea reproducible.
 */

process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';

const TEST_DEFAULTS: Record<string, string> = {
  JWT_SECRET: 'test-jwt-secret-de-al-menos-32-caracteres!!',
  JWT_REFRESH_SECRET: 'test-jwt-refresh-secret-de-32-caracteres!!',
  JWT_EXPIRATION: '15m',
  JWT_REFRESH_EXPIRATION: '7d',
  SUR_SEED_EMAIL: 'root@e2e.test',
  SUR_SEED_PASSWORD: 'RootE2E-Password1!',
  SUR_SEED_USERNAME: 'root-e2e',
  SUR_SEED_NAME: 'Root E2E',
  LOG_LEVEL: 'error',
  ALLOWED_ORIGINS: 'http://localhost:3005',
};

for (const [key, value] of Object.entries(TEST_DEFAULTS)) {
  if (!process.env[key]) process.env[key] = value;
}

/** Credenciales del ROOT sembrado, para los tests de login. */
export const E2E_ROOT = {
  email: process.env.SUR_SEED_EMAIL as string,
  password: process.env.SUR_SEED_PASSWORD as string,
};

/** `true` si el entorno tiene lo mínimo para levantar la app contra una BD. */
export const hasDatabase = (): boolean =>
  typeof process.env.DATABASE_URL === 'string' &&
  process.env.DATABASE_URL.length > 0;
