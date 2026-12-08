import { AvatarRuleViolationError } from './avatar.rules';

export const MAX_SOURCE_PHOTOS = 6;
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const AVATAR_UPLOAD_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

/** Extension of an uploaded image from its first bytes; throws on anything else. */
export const imageExtension = (bytes: Buffer): 'png' | 'jpg' | 'webp' => {
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
    throw new AvatarRuleViolationError(
      'AVATAR_UPLOAD_SIZE',
      'La imagen debe pesar menos de 12 MB.',
    );
  }
  if (bytes.subarray(0, 4).toString('hex') === '89504e47') return 'png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'webp';
  throw new AvatarRuleViolationError(
    'AVATAR_UPLOAD_TYPE',
    'Sube una imagen PNG, JPG o WebP.',
  );
};

/** Next `source-<n>.<ext>` name not taken yet. */
export const nextSourceName = (
  taken: readonly string[],
  extension: string,
): string => {
  const numbers = taken.map(file =>
    Number(/^source-(\d+)\./.exec(file)?.[1] ?? 0),
  );
  return `source-${Math.max(0, ...numbers) + 1}.${extension}`;
};

/** Photos of a real person need the consent box ticked (plan, decision 9). */
export const assertConsent = (consent: unknown): void => {
  if (consent !== true && consent !== 'true' && consent !== '1') {
    throw new AvatarRuleViolationError(
      'AVATAR_CONSENT',
      'Confirma que la persona de las fotos eres tú o te dio permiso para crear su avatar.',
    );
  }
};

export const VISION_STYLE_PROMPT =
  'Describe only the visual art style of this image in one English sentence of at most 40 words: medium, rendering, line work, palette, lighting and texture. Do not describe the subject, people, text or brands.';

export const enhanceDescriptionPrompt = (
  kind: string,
  description: string,
) => ({
  system:
    'Eres director de arte. Reescribes la descripción de un personaje para generarlo con IA de imagen: rasgos de la cara, cabello, edad aparente, ropa, colores y actitud, en español, en un solo párrafo de 40 a 90 palabras. Sin nombres de famosos, marcas ni detalles sensibles. Responde solo con la descripción.',
  user: `Tipo de personaje: ${kind}.\nDescripción del usuario: ${description}`,
});

/** Strips quotes, labels and extra lines from a model reply. */
export const cleanModelLine = (raw: string, max: number): string =>
  raw
    .replace(/^["'«\s]+|["'»\s]+$/g, '')
    .replace(/^(descripci\u00f3n|description|style)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
