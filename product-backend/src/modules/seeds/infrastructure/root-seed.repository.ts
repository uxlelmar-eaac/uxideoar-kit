/* eslint-disable no-console -- El seed se ejecuta ANTES de que exista el
   contenedor de Nest (y por tanto el logger de Winston), y también como CLI
   independiente. console es aquí el único canal de salida disponible. */
import type { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { branding } from '../../../common/config/branding';
import { buildRestoreData } from '../../../common/domain/soft-delete';

/** Nombre del lock consultivo: neutro y derivado del slug del proyecto. */
const ADVISORY_LOCK_KEY = `${branding.appSlug}-root-seed-lock`;

export class RootSeedRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runIdempotentRootUserSeed(params: {
    username: string | undefined;
    email: string;
    plainPassword: string;
    name: string;
  }): Promise<void> {
    const { username, email, plainPassword, name } = params;

    await this.prisma.$transaction(async tx => {
      // Serializa el seed entre réplicas que arrancan a la vez.
      await tx.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        ADVISORY_LOCK_KEY,
      );

      // El email siempre identifica; el username solo si está definido.
      // Con `equals: undefined` Prisma descarta la condición y el OR pasaría a
      // contener un objeto vacío, que casa con CUALQUIER fila: el seed creería
      // que el ROOT ya existe y nunca lo crearía.
      const identityFilters: Array<Record<string, unknown>> = [
        { email: { equals: email, mode: 'insensitive' } },
      ];
      if (username) {
        identityFilters.push({
          username: { equals: username, mode: 'insensitive' },
        });
      }

      const existing = await tx.user.findFirst({
        where: { OR: identityFilters },
      });

      if (existing) {
        // El borrado lógico no debe dejar al sistema sin ROOT: si la fila existe
        // pero está en papelera o marcada para purga, se restaura y se reasegura
        // el rol ROOT en lugar de salir sin hacer nada.
        if (existing.isDeleted || existing.deletionStage !== 'NONE') {
          await tx.user.update({
            where: { id: existing.id },
            data: {
              ...buildRestoreData(),
              role: 'ROOT',
              isEmailVerified: true,
            },
          });
          console.log(
            '[SEED] Usuario ROOT existía con borrado lógico: restaurado y reactivado.',
          );
          return;
        }

        console.log(
          '[SEED] Usuario ROOT ya existe. Sin cambios (idempotente).',
        );
        return;
      }

      const passwordHash = await bcrypt.hash(plainPassword, 12);
      await tx.user.create({
        data: {
          username,
          email,
          passwordHash,
          role: 'ROOT',
          name,
          isEmailVerified: true,
        },
      });
      console.log('[SEED] Usuario ROOT creado correctamente.');
    });
  }
}
