import type { CurrentUser } from '@/common/core/access/types';

/**
 * Usuario actual expuesto por `GET /users/me`.
 *
 * Es un ALIAS del contrato canónico (`common/core/access/types.ts`), no una
 * segunda definición: antes había dos formas distintas del mismo usuario y
 * cada capa se creía la buena.
 */
export type Client = CurrentUser;

export type { CurrentUser };
