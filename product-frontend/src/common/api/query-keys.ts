/**
 * Factoría común de claves de React Query.
 *
 * Antes cada módulo inventaba su propio estilo (`['auditor','logs']`,
 * `['root','users',params]`, `['manager','current-user']`), lo que hacía
 * imposible invalidar por prefijo de forma predecible. Ahora todas las claves
 * se construyen igual:
 *
 *   scope            -> ['root']
 *   scope + entidad  -> ['root', 'users']
 *   + filtros        -> ['root', 'users', { page: 1 }]
 *
 * Así `invalidateQueries({ queryKey: keys.all })` invalida el módulo entero y
 * `invalidateQueries({ queryKey: keys.list() })` solo los listados.
 */

/** Filtros serializables que forman parte de una clave. */
export type QueryKeyParams = Record<string, unknown>;

export type EntityQueryKeys = {
  /** Prefijo de la entidad: invalida todas sus variantes. */
  all: readonly unknown[];
  /** Listados de la entidad, opcionalmente filtrados. */
  list: (params?: QueryKeyParams) => readonly unknown[];
  /** Un elemento concreto de la entidad. */
  detail: (id: string | number) => readonly unknown[];
};

export type ScopedQueryKeys<TEntity extends string> = {
  /** Prefijo del módulo: invalida todo lo del scope. */
  all: readonly unknown[];
  /** Clave arbitraria dentro del scope (para recursos sin entidad propia). */
  key: (...parts: readonly unknown[]) => readonly unknown[];
} & Record<TEntity, EntityQueryKeys>;

/**
 * Elimina las claves con valor `undefined` para que dos llamadas equivalentes
 * (`{ page: 1 }` y `{ page: 1, search: undefined }`) compartan caché.
 */
export function normalizeQueryParams(params?: QueryKeyParams): QueryKeyParams {
  if (!params) return {};
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries);
}

/** Crea el juego de claves de un módulo a partir de su scope y sus entidades. */
export function createQueryKeys<TEntity extends string>(
  scope: string,
  entities: readonly TEntity[],
): ScopedQueryKeys<TEntity> {
  const all = [scope] as const;

  const base = {
    all,
    key: (...parts: readonly unknown[]) => [scope, ...parts] as const,
  };

  const byEntity = {} as Record<TEntity, EntityQueryKeys>;
  for (const entity of entities) {
    byEntity[entity] = {
      all: [scope, entity] as const,
      list: (params?: QueryKeyParams) =>
        [scope, entity, 'list', normalizeQueryParams(params)] as const,
      detail: (id: string | number) => [scope, entity, 'detail', id] as const,
    };
  }

  return { ...base, ...byEntity };
}
