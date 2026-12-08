/**
 * What the microphone recorder needs to know about the browser it runs in. Kept free of React
 * and of `window` (except `readMicAvailability`) so every rule is testable.
 */

/** The recorder stops by itself here; the cloning engine reads at most 20 s. */
export const RECORDER_MAX_SECONDS = 20;
/** Below this the clone sounds generic; the backend refuses under 4 s. */
export const RECORDER_MIN_SECONDS = 5;

/** Read aloud while recording: ~12 s at a calm pace, varied sounds, no names. */
export const READING_PHRASE =
  'Hoy quiero contarte una historia breve. Cada mañana camino hasta el parque, saludo a los vecinos y miro cómo cambia la luz entre los árboles. Me gusta empezar el día con calma.';

/**
 * Containers in order of preference: Chrome, Edge and Android take WebM/Opus, Firefox Ogg/Opus,
 * Safari (macOS and iOS) MP4/AAC. The server converts any of them.
 */
export const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm',
  'audio/ogg',
  'audio/aac',
] as const;

/** The first container this browser records, or `undefined` to let it choose. */
export function pickRecorderMime(isTypeSupported?: (type: string) => boolean): string | undefined {
  if (!isTypeSupported) return undefined;
  return RECORDER_MIME_CANDIDATES.find(type => {
    try {
      return isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

export type MicAvailability = 'ok' | 'insecure' | 'unsupported';

export interface MicEnvironment {
  isSecureContext: boolean | undefined;
  hasGetUserMedia: boolean;
  hasMediaRecorder: boolean;
}

/**
 * Browsers only expose the microphone to https:// pages and localhost; on plain http over the
 * local network `navigator.mediaDevices` does not even exist, so that case is told apart first.
 */
export function micAvailability(env: MicEnvironment): MicAvailability {
  if (env.isSecureContext === false) return 'insecure';
  if (!env.hasGetUserMedia || !env.hasMediaRecorder) return 'unsupported';
  return 'ok';
}

export function readMicAvailability(): MicAvailability {
  if (typeof window === 'undefined') return 'unsupported';
  return micAvailability({
    isSecureContext: window.isSecureContext,
    hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === 'function',
    hasMediaRecorder: typeof window.MediaRecorder === 'function',
  });
}

/** A Spanish sentence for what went wrong when asking for or using the microphone. */
export function micErrorMessage(error: unknown): string {
  const name =
    error instanceof Error || (typeof error === 'object' && error !== null && 'name' in error)
      ? String((error as { name: unknown }).name)
      : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'No diste permiso para usar el micrófono. Actívalo en el candado o los ajustes del sitio de tu navegador y vuelve a intentarlo.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'No encontramos ningún micrófono. Conecta uno (o revisa que el del teléfono no esté desactivado) y vuelve a intentarlo.';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'El micrófono está ocupado por otra aplicación o pestaña. Ciérrala y vuelve a intentarlo.';
    case 'NotSupportedError':
      return 'Este navegador no puede grabar audio. Usa una versión reciente de Chrome, Firefox, Edge o Safari, o sube un audio.';
    default:
      return 'No se pudo grabar con el micrófono. Vuelve a intentarlo o sube un audio.';
  }
}

/** `0:07` for 7.4 s. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * Loudness 0..1 of an analyser's time-domain bytes (silence is 128). Speech peaks around
 * 0.1-0.3 RMS, so it is scaled up to fill the meter.
 */
export function levelFromSamples(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const centered = (samples[index] - 128) / 128;
    sum += centered * centered;
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 3.5);
}
