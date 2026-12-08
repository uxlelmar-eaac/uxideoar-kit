/* eslint-disable no-console -- El seed se ejecuta ANTES de que exista el
   contenedor de Nest (y por tanto el logger de Winston), y también como CLI
   independiente. console es aquí el único canal de salida disponible. */
import { PrismaClient } from '@prisma/client';
import { waitForDatabase } from '../../common/infrastructure/database/wait-for-database';
import { RunRootSeedUseCase } from './application/run-root-seed.use-case';
import { RootSeedRepository } from './infrastructure/root-seed.repository';

const prisma = new PrismaClient();

/**
 * Punto de entrada imperativo del seed (usado por `main.ts` antes de levantar
 * Nest y por el CLI `npm run seed:root`). Abre su propio `PrismaClient`.
 *
 * Si prefieres ejecutarlo dentro del contenedor de Nest, usa `SeedsModule` y
 * resuelve `RunRootSeedUseCase` desde la app ya creada.
 */
export async function runRootSeed(): Promise<void> {
  await waitForDatabase(prisma, {
    onRetry: ({ attempt, maxAttempts, delayMs }) => {
      console.warn(
        `[SEED] Postgres unreachable (attempt ${attempt}/${maxAttempts}). Retrying in ${delayMs}ms...`,
      );
    },
  });
  const repo = new RootSeedRepository(prisma);
  const useCase = new RunRootSeedUseCase(repo);
  await useCase.execute();
}

async function runSeedCli() {
  try {
    await runRootSeed();
  } catch (error) {
    console.error('[SEED] Error ejecutando el seed del usuario ROOT:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  void runSeedCli();
}
