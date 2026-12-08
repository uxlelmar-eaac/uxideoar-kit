import {
  MAX_ASSET_BYTES,
  MAX_VIDEO_BYTES,
  AssetRuleViolationError,
  assertAssetUpload,
  sanitizeAssetName,
  sniffImage,
} from './asset';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);

describe('sniffImage', () => {
  it('recognises PNG, JPEG and WebP by their signature', () => {
    expect(sniffImage(png)).toEqual({ kind: 'IMAGE', mimeType: 'image/png', extension: 'png' });
    expect(sniffImage(jpeg)).toEqual({ kind: 'IMAGE', mimeType: 'image/jpeg', extension: 'jpg' });
    expect(sniffImage(webp)).toEqual({ kind: 'IMAGE', mimeType: 'image/webp', extension: 'webp' });
  });

  it('refuses anything else, whatever the file claims to be', () => {
    expect(sniffImage(Buffer.from('soy un texto disfrazado de png'))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });
});

describe('assertAssetUpload', () => {
  it('accepts a real image and fixes the extension', () => {
    expect(assertAssetUpload(png, 'Fondo de la cocina.PNG')).toEqual({
      kind: 'IMAGE',
      mimeType: 'image/png',
      extension: 'png',
      name: 'Fondo de la cocina.png',
    });
  });

  it('rejects an empty file, a text file and an oversized one', () => {
    expect(() => assertAssetUpload(Buffer.alloc(0), 'x.png')).toThrow(/vacío/);
    expect(() => assertAssetUpload(Buffer.from('hola'), 'x.png')).toThrow(/PNG, JPEG o WebP/);
    const huge = Buffer.concat([png, Buffer.alloc(MAX_ASSET_BYTES)]);
    expect(() => assertAssetUpload(huge, 'x.png')).toThrow(/6 MB/);
  });

  it('uses a neutral name when the client sends nothing usable', () => {
    expect(assertAssetUpload(png, '???').name).toBe('imagen.png');
  });
});

describe('audio en la biblioteca', () => {
  const mp3conEtiqueta = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64)]);
  const mp3SinEtiqueta = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(64)]);
  const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WAVE')]);

  it('reconoce MP3 (con y sin etiqueta) y WAV', () => {
    expect(sniffImage(mp3conEtiqueta)).toEqual({ kind: 'AUDIO', mimeType: 'audio/mpeg', extension: 'mp3' });
    expect(sniffImage(mp3SinEtiqueta)).toEqual({ kind: 'AUDIO', mimeType: 'audio/mpeg', extension: 'mp3' });
    expect(sniffImage(wav)).toEqual({ kind: 'AUDIO', mimeType: 'audio/wav', extension: 'wav' });
  });

  it('guarda el tipo detectado, no el que dice el cliente', () => {
    expect(assertAssetUpload(mp3conEtiqueta, 'cancion.mp3').kind).toBe('AUDIO');
    expect(assertAssetUpload(png, 'imagen.mp3').kind).toBe('IMAGE');
  });
});

describe('clips de video en la biblioteca', () => {
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(16)]);
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(16)]);

  it('reconoce MP4 y WebM por su firma', () => {
    expect(sniffImage(mp4)).toEqual({ kind: 'VIDEO', mimeType: 'video/mp4', extension: 'mp4' });
    expect(sniffImage(webm)).toEqual({ kind: 'VIDEO', mimeType: 'video/webm', extension: 'webm' });
  });

  it('deja pasar un clip de más de 6 MB pero no una imagen de ese tamaño', () => {
    const clip = Buffer.concat([mp4, Buffer.alloc(MAX_ASSET_BYTES)]);
    expect(assertAssetUpload(clip, 'toma.mov').extension).toBe('mp4');
    expect(() => assertAssetUpload(Buffer.concat([mp4, Buffer.alloc(MAX_VIDEO_BYTES)]), 'x.mp4')).toThrow(/40 MB/);
  });
});

describe('sanitizeAssetName', () => {
  it('drops directories and dangerous characters', () => {
    expect(sanitizeAssetName('../../etc/passwd', 'png')).toBe('passwd.png');
    expect(sanitizeAssetName('fondo;rm -rf', 'png')).toBe('fondo rm -rf.png');
  });

  it('truncates a very long name', () => {
    const name = sanitizeAssetName(`${'a'.repeat(300)}.png`, 'png');
    expect(name.length).toBeLessThanOrEqual(125);
    expect(name.endsWith('.png')).toBe(true);
  });

  it('is idempotent for a clean name', () => {
    expect(sanitizeAssetName('escena 1', 'jpg')).toBe('escena 1.jpg');
  });
});

describe('AssetRuleViolationError', () => {
  it('carries a stable code', () => {
    const error = new AssetRuleViolationError('asset_empty', 'vacío');
    expect(error.code).toBe('asset_empty');
    expect(error.name).toBe('AssetRuleViolationError');
  });
});
