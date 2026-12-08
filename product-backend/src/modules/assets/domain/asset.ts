/**
 * Material del usuario: imágenes que sirven de fondo a una escena.
 *
 * El tipo se decide por los primeros bytes, no por lo que diga el cliente: un
 * archivo con extensión `.png` que no lo es nunca entra a la biblioteca.
 */

export const ASSET_KIND = {
  IMAGE: 'IMAGE',
  AUDIO: 'AUDIO',
  /** Short clip used as a moving scene background. */
  VIDEO: 'VIDEO',
} as const;

export type AssetKind = (typeof ASSET_KIND)[keyof typeof ASSET_KIND];

export const MAX_ASSET_BYTES = 6 * 1024 * 1024;
/** Short clips weigh more than stills: a 15 s 1080p clip fits. */
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
export const MAX_ASSET_NAME_LENGTH = 120;

export class AssetRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AssetRuleViolationError';
  }
}

export interface SniffedImage {
  readonly kind: AssetKind;
  readonly mimeType: string;
  readonly extension: string;
}

const startsWith = (buffer: Buffer, bytes: readonly number[]): boolean =>
  buffer.length >= bytes.length && bytes.every((byte, index) => buffer[index] === byte);

/** Accepts PNG, JPEG and WebP by their signature; everything else is refused. */
export function sniffImage(buffer: Buffer): SniffedImage | null {
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: ASSET_KIND.IMAGE, mimeType: 'image/png', extension: 'png' };
  }
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) {
    return { kind: ASSET_KIND.IMAGE, mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (startsWith(buffer, [0x52, 0x49, 0x46, 0x46]) && buffer.length > 11) {
    const container = buffer.subarray(8, 12).toString('ascii');
    if (container === 'WEBP') {
      return { kind: ASSET_KIND.IMAGE, mimeType: 'image/webp', extension: 'webp' };
    }
    if (container === 'WAVE') {
      return { kind: ASSET_KIND.AUDIO, mimeType: 'audio/wav', extension: 'wav' };
    }
  }
  // MP4/MOV: caja `ftyp` en el byte 4. WebM: cabecera EBML.
  if (buffer.length > 11 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { kind: ASSET_KIND.VIDEO, mimeType: 'video/mp4', extension: 'mp4' };
  }
  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { kind: ASSET_KIND.VIDEO, mimeType: 'video/webm', extension: 'webm' };
  }
  // MP3: etiqueta ID3 o una trama MPEG sin ella.
  if (buffer.subarray(0, 3).toString('ascii') === 'ID3') {
    return { kind: ASSET_KIND.AUDIO, mimeType: 'audio/mpeg', extension: 'mp3' };
  }
  if (buffer.length > 1 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
    return { kind: ASSET_KIND.AUDIO, mimeType: 'audio/mpeg', extension: 'mp3' };
  }
  return null;
}

/** Rejects what the library cannot store, and returns what it can. */
export function assertAssetUpload(buffer: Buffer, originalName: string): SniffedImage & {
  readonly name: string;
} {
  if (buffer.length === 0) {
    throw new AssetRuleViolationError('asset_empty', 'El archivo está vacío.');
  }
  if (buffer.length > MAX_VIDEO_BYTES) {
    throw new AssetRuleViolationError(
      'asset_too_large',
      `El archivo no puede pasar de ${Math.round(MAX_VIDEO_BYTES / (1024 * 1024))} MB.`,
    );
  }
  const sniffed = sniffImage(buffer);
  if (!sniffed) {
    throw new AssetRuleViolationError(
      'asset_type_unsupported',
      'Solo se admiten imágenes PNG, JPEG o WebP, audio MP3/WAV o video MP4/WebM.',
    );
  }
  if (sniffed.kind !== ASSET_KIND.VIDEO && buffer.length > MAX_ASSET_BYTES) {
    throw new AssetRuleViolationError(
      'asset_too_large',
      `La imagen o el audio no pueden pasar de ${Math.round(MAX_ASSET_BYTES / (1024 * 1024))} MB.`,
    );
  }
  return { ...sniffed, name: sanitizeAssetName(originalName, sniffed.extension) };
}

/** Keeps a readable name and drops any path the client tries to smuggle in. */
export function sanitizeAssetName(originalName: string, extension: string): string {
  const withoutPath = originalName.split(/[\\/]/).pop() ?? '';
  const withoutExtension = withoutPath.replace(/\.[^.]+$/, '');
  // Los caracteres peligrosos se vuelven espacio en vez de desaparecer: así
  // «fondo;rm» no queda como «fondorm».
  const clean = withoutExtension
    .replace(/[^\p{L}\p{N} ._-]/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, MAX_ASSET_NAME_LENGTH);
  return `${clean.length > 0 ? clean : 'imagen'}.${extension}`;
}
