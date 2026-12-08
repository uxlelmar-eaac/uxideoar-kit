/**
 * A voice sample recorded in the browser. Each browser picks its own container: Chrome and
 * Edge send WebM/Opus, Firefox Ogg/Opus, Safari (macOS and iOS) MP4/AAC; some send WAV or MP3.
 * The bytes are recognized by their signature, never by the declared type.
 */
export const RECORDING_CONTENT_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'video/webm',
  'video/mp4',
  'application/octet-stream',
] as const;

/** Phones record ~1 MB per minute of Opus/AAC; this leaves room for WAV. */
export const RECORDING_MAX_BYTES = 6 * 1024 * 1024;
/** The recorder stops itself at 20 s; a little slack for the encoder. */
export const RECORDING_MAX_SECONDS = 30;
export const RECORDING_MIN_SECONDS = 4;

export type RecordingContainer = 'webm' | 'ogg' | 'mp4' | 'wav' | 'mp3';

export class VoiceRecordingRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const startsWith = (buffer: Buffer, bytes: readonly number[]): boolean =>
  buffer.length >= bytes.length &&
  bytes.every((byte, index) => buffer[index] === byte);

/** The container of a recording by its first bytes, or `null` when it is not audio we read. */
export function sniffRecording(buffer: Buffer): RecordingContainer | null {
  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return 'webm';
  if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return 'ogg';
  if (buffer.length > 11 && buffer.subarray(4, 8).toString('latin1') === 'ftyp')
    return 'mp4';
  if (
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WAVE'
  ) {
    return 'wav';
  }
  if (buffer.subarray(0, 3).toString('latin1') === 'ID3') return 'mp3';
  if (buffer.length > 1 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
    return 'mp3';
  return null;
}

/** Checks size and container before anything touches the disk. */
export function assertRecordingBytes(buffer: unknown): {
  bytes: Buffer;
  container: RecordingContainer;
} {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new VoiceRecordingRuleError(
      'recording_empty',
      'La grabación llegó vacía. Vuelve a grabar.',
    );
  }
  if (buffer.length > RECORDING_MAX_BYTES) {
    throw new VoiceRecordingRuleError(
      'recording_too_big',
      'La grabación es demasiado grande (máximo 6 MB).',
    );
  }
  const container = sniffRecording(buffer);
  if (!container) {
    throw new VoiceRecordingRuleError(
      'recording_format',
      'No reconocemos el formato de la grabación. Prueba con otro navegador o sube un MP3 o WAV.',
    );
  }
  return { bytes: buffer, container };
}

export function assertRecordingSeconds(seconds: number): void {
  if (!(seconds >= RECORDING_MIN_SECONDS)) {
    throw new VoiceRecordingRuleError(
      'recording_short',
      `La grabación dura ${Number.isFinite(seconds) ? seconds.toFixed(1) : '0'} s; graba al menos ${RECORDING_MIN_SECONDS} s leyendo la frase.`,
    );
  }
  if (seconds > RECORDING_MAX_SECONDS) {
    throw new VoiceRecordingRuleError(
      'recording_long',
      `La grabación dura ${seconds.toFixed(1)} s; el máximo es ${RECORDING_MAX_SECONDS} s.`,
    );
  }
}

/** `grabacion-de-voz-2026-11-19-143205.mp3`, in the server's local time: unique per take. */
export function recordingAssetName(at: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `grabacion-de-voz-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}.mp3`;
}
