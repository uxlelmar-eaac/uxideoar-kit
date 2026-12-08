import { createQueryKeys } from './query-keys';

/**
 * Claves de la sesión actual (`GET /users/me`).
 *
 * Vive fuera de cualquier módulo `'use client'` a propósito: la importan tanto
 * hooks de cliente como ficheros `model/` que no deben arrastrar React.
 *
 * Es la ÚNICA clave del usuario autenticado: los 4 paneles la comparten, así
 * que una sola invalidación refresca guard, sidebar y perfil a la vez.
 */
export const sessionQueryKeys = createQueryKeys('session', ['currentUser']);

/** Clave canónica de `GET /users/me`. */
export const CURRENT_USER_QUERY_KEY = sessionQueryKeys.currentUser.all;
