/**
 * Claves de objeto con prefijo de dominio.
 * En disco local el prefijo elige la raíz (ASSETS_DIR / AVATARS / RENDER);
 * en R2 es el path dentro del bucket.
 */

export const assetObjectKey = (relativeOrKey: string): string => {
  const normalized = relativeOrKey.replace(/\\/g, '/').replace(/^\/+/, '');
  return normalized.startsWith('assets/') ? normalized : `assets/${normalized}`;
};

/** Ruta relativa legacy guardada en DB (`12/uuid.png`) a partir de la clave. */
export const assetRelativePath = (objectKey: string): string => {
  const normalized = objectKey.replace(/\\/g, '/').replace(/^\/+/, '');
  return normalized.startsWith('assets/')
    ? normalized.slice('assets/'.length)
    : normalized;
};

export const avatarObjectKey = (avatarId: string, fileName: string): string =>
  `avatars/${avatarId}/${fileName}`;

export const renderObjectKey = (jobId: string, relativePath: string): string =>
  `renders/${jobId}/${relativePath.replace(/\\/g, '/')}`;
