import type { ObjectStoragePort } from './object-storage.port';

/**
 * Acceso opcional al puerto desde helpers no-DI (p. ej. avatar-storage).
 * Lo enlaza `ObjectStorageModule` al arrancar.
 */
let bound: ObjectStoragePort | null = null;

export const bindObjectStorage = (port: ObjectStoragePort): void => {
  bound = port;
};

export const getObjectStorage = (): ObjectStoragePort | null => bound;
