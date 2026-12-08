import { Prisma } from '@prisma/client';

/**
 * Extensión de Prisma Client que aplica el filtrado de borrado lógico de forma
 * AUTOMÁTICA sobre el modelo `User`. Así ninguna consulta de lectura puede
 * "olvidarse" de excluir usuarios borrados.
 *
 * - En operaciones de lectura inyecta `where.isDeleted = false` salvo que el
 *   caller ya haya definido `isDeleted` explícitamente, o pida incluir borrados
 *   con el helper `withDeleted(...)`.
 * - No toca escrituras (update/delete/upsert) ni `findUnique` (su `where` solo
 *   admite campos únicos), de modo que las transiciones de etapa siguen
 *   funcionando sobre filas ya borradas (p. ej. restaurar).
 */

/** Clave interna para señalar "incluir borrados". Se elimina antes de llegar a Prisma. */
export const WITH_DELETED = '$withDeleted' as const;

const FILTERED_READ_OPS = new Set<string>([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);

/**
 * Envuelve los argumentos de una consulta para incluir también los registros
 * borrados lógicamente. La clave extra se descarta dentro de la extensión, por
 * lo que es transparente para los tipos de Prisma.
 */
export function withDeleted<T extends object>(args: T = {} as T): T {
  return { ...args, [WITH_DELETED]: true };
}

export const softDeleteExtension = Prisma.defineExtension(client =>
  client.$extends({
    name: 'soft-delete',
    query: {
      user: {
        $allOperations({ operation, args, query }) {
          const next = (args ?? {}) as Record<string, unknown>;

          const includeDeleted = next[WITH_DELETED] === true;
          if (WITH_DELETED in next) {
            delete next[WITH_DELETED];
          }

          if (FILTERED_READ_OPS.has(operation) && !includeDeleted) {
            const where = (next.where ?? {}) as Record<string, unknown>;
            if (where.isDeleted === undefined) {
              where.isDeleted = false;
              next.where = where;
            }
          }

          return query(next);
        },
      },
    },
  }),
);
