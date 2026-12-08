import { httpClient } from '@/common/api/HttpClient';

/** How a saved voice is narrated: a catalog voice with adjustments, or a local clone of a sample. */
export type VoiceProfileEngine = 'edge' | 'clone';

export interface VoiceAdjustments {
  /** Semitones; negative is deeper, positive is higher. */
  pitchSemitones: number;
  /** Playback rate; 1 is the original pace. */
  speed: number;
  /** Formant shift in semitones; negative sounds bigger, positive lighter. */
  timbreSemitones: number;
}

export interface VoiceProfile extends VoiceAdjustments {
  id: string;
  /** Reference stored wherever a voice is chosen: `lib:<id>`. */
  ref: string;
  name: string;
  engine: VoiceProfileEngine;
  baseVoiceId: string | null;
  referenceSeconds: number | null;
  consentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CloneEngineState = 'off' | 'down' | 'up';

export interface VoiceEngineStatus {
  clone: {
    state: CloneEngineState;
    device?: string;
    modelLoaded?: boolean;
    model?: string;
    license?: string;
  };
  rubberband: boolean;
}

export interface VoicePresetInput extends Partial<VoiceAdjustments> {
  name: string;
  fromVoiceId: string;
}

export interface VoiceCloneInput extends Partial<VoiceAdjustments> {
  name: string;
  assetId: number;
  consentConfirmed: boolean;
}

export interface VoicePreviewInput extends Partial<VoiceAdjustments> {
  voiceId: string;
  text?: string;
}

export const NEUTRAL_ADJUSTMENTS: VoiceAdjustments = { pitchSemitones: 0, speed: 1, timbreSemitones: 0 };

/** Cloning a sample on a CPU loads the model and can take a few minutes. */
const CLONE_TIMEOUT_MS = 900_000;

export const listVoiceLibrary = (): Promise<VoiceProfile[]> => httpClient.get('/voices/library');

export const getVoiceEngine = (): Promise<VoiceEngineStatus> => httpClient.get('/voices/library/engine');

export const createVoicePreset = (input: VoicePresetInput): Promise<VoiceProfile> =>
  httpClient.post('/voices/library', input);

export const cloneVoice = (input: VoiceCloneInput): Promise<VoiceProfile> =>
  httpClient.post('/voices/library/clone', input, { timeoutMs: CLONE_TIMEOUT_MS });

export const updateVoiceProfile = (
  id: string,
  patch: Partial<VoiceAdjustments> & { name?: string },
): Promise<VoiceProfile> => httpClient.patch(`/voices/library/${id}`, patch);

export const deleteVoiceProfile = (id: string): Promise<void> => httpClient.delete(`/voices/library/${id}`);

const ERROR_COPY: Record<string, string> = {
  voice_clone_consent_required: 'Confirma que tienes permiso de la persona cuya voz vas a clonar.',
};

/** Spanish text for an error the backend answered with a code. */
export const voiceErrorMessage = (message: string): string => ERROR_COPY[message] ?? message;

const previewError = async (response: Response): Promise<Error> => {
  const body: unknown = await response.json().catch(() => null);
  const message =
    typeof body === 'object' && body !== null && 'message' in body ? (body as { message: unknown }).message : null;
  return new Error(
    typeof message === 'string' ? voiceErrorMessage(message) : `No se pudo generar la prueba (${response.status}).`,
  );
};

const PREVIEW_URL = '/backend/voices/library/preview';
/** A cloned take on a CPU may need a few minutes; past this the test gives up. */
const PREVIEW_DEADLINE_MS = 15 * 60_000;

const sendPreview = (path: string, input: VoicePreviewInput | null, signal?: AbortSignal): Promise<Response> =>
  fetch(path, {
    method: input ? 'POST' : 'GET',
    credentials: 'include',
    headers: { ...(input ? { 'Content-Type': 'application/json' } : {}), Accept: 'audio/mpeg, application/json' },
    body: input ? JSON.stringify(input) : undefined,
    signal,
  });

/** One request, retried once after a session refresh. */
const askPreview = async (path: string, input: VoicePreviewInput | null, signal?: AbortSignal) => {
  const response = await sendPreview(path, input, signal);
  if (response.status !== 401 || !(await httpClient.refreshSession())) return response;
  return sendPreview(path, input, signal);
};

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

/**
 * The test phrase in the chosen voice with the given adjustments, as an MP3 blob. The HTTP
 * client only reads JSON, so this goes through fetch. A clone that is still speaking answers
 * 202 with a ticket, asked again until the audio is ready.
 */
export const previewVoice = async (input: VoicePreviewInput, signal?: AbortSignal): Promise<Blob> => {
  const deadline = Date.now() + PREVIEW_DEADLINE_MS;
  let response = await askPreview(PREVIEW_URL, input, signal);
  while (response.status === 202) {
    if (Date.now() > deadline) throw new Error('La prueba de voz tardó demasiado. Inténtalo de nuevo.');
    const pending = (await response.json()) as { ticket: string; retryAfterMs?: number };
    await pause(pending.retryAfterMs ?? 2000, signal);
    response = await askPreview(`${PREVIEW_URL}/${encodeURIComponent(pending.ticket)}`, null, signal);
  }
  if (!response.ok) throw await previewError(response);
  return response.blob();
};
