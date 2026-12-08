import type { Asset } from '@/modules/assets/api/assets.api';

/**
 * Sends a microphone recording as it came out of the browser (WebM, Ogg or MP4); the server
 * converts it to MP3 and keeps it in the audio library.
 */
export async function uploadVoiceRecording(recording: Blob): Promise<Asset> {
  const response = await fetch('/backend/voices/library/recordings', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': recording.type || 'application/octet-stream' },
    body: recording,
  });
  if (!response.ok) {
    const detail: unknown = await response.json().catch(() => ({}));
    const message =
      typeof detail === 'object' && detail !== null && 'message' in detail
        ? String((detail as { message: unknown }).message)
        : response.status === 413
          ? 'La grabación es demasiado grande. Graba menos de 20 segundos.'
          : `No se pudo guardar la grabación (${response.status}).`;
    throw new Error(message);
  }
  return (await response.json()) as Asset;
}
