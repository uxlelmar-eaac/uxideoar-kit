import {
  parseCreatedVoiceId,
  parseDesignedVoiceId,
  parseTimedSpeech,
  parseVoiceList,
  toCompositionPlan,
  type CompositionSection,
  type NarrationVoiceSettings,
  type ProviderVoice,
  type TimedSpeech,
} from '../domain/audio-generation';

export class ElevenLabsRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ElevenLabsRequestError';
  }
}

export interface ElevenLabsCredentials {
  readonly apiKey: string;
  readonly baseUrl: string;
}

export interface VoiceSample {
  readonly bytes: Buffer;
  readonly fileName: string;
  readonly mimeType: string;
}

const NARRATION_MODEL = 'eleven_multilingual_v2';
const MUSIC_MODEL = 'music_v1';
const VOICE_PAGE_SIZE = 100;
const SHORT_TIMEOUT_MS = 30_000;
const LONG_TIMEOUT_MS = 180_000;
/** Between 0 and 1: how literally the effect follows its description. */
const SOUND_EFFECT_PROMPT_INFLUENCE = 0.5;

/** Thin HTTP client for the ElevenLabs API, spending the user's own key. */
export class ElevenLabsClient {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async listVoices(credentials: ElevenLabsCredentials): Promise<ProviderVoice[]> {
    const body = await this.json(credentials, `/v2/voices?page_size=${VOICE_PAGE_SIZE}&sort=name`, {
      method: 'GET',
    });
    return parseVoiceList(body);
  }

  narrate(credentials: ElevenLabsCredentials, voiceId: string, text: string): Promise<Buffer> {
    return this.audio(credentials, `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      text,
      model_id: NARRATION_MODEL,
    });
  }

  composeMusic(
    credentials: ElevenLabsCredentials,
    prompt: string,
    lengthMs: number,
    instrumental: boolean,
  ): Promise<Buffer> {
    return this.audio(credentials, '/v1/music?output_format=mp3_44100_128', {
      prompt,
      music_length_ms: lengthMs,
      model_id: MUSIC_MODEL,
      force_instrumental: instrumental,
    });
  }

  /** Narration with the voice settings and one timing per character, for captions. */
  async narrateTimed(
    credentials: ElevenLabsCredentials,
    voiceId: string,
    text: string,
    settings: NarrationVoiceSettings,
  ): Promise<TimedSpeech> {
    const body = await this.json(
      credentials,
      `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          model_id: NARRATION_MODEL,
          voice_settings: {
            stability: settings.stability,
            similarity_boost: settings.similarity,
            style: settings.style,
            speed: settings.speed,
            use_speaker_boost: true,
          },
        }),
      },
      LONG_TIMEOUT_MS,
    );
    return parseTimedSpeech(body);
  }

  /** Music that follows a plan of timed sections instead of one prompt. */
  composePlannedMusic(
    credentials: ElevenLabsCredentials,
    prompt: string,
    instrumental: boolean,
    sections: readonly CompositionSection[],
  ): Promise<Buffer> {
    return this.audio(credentials, '/v1/music?output_format=mp3_44100_128', {
      composition_plan: toCompositionPlan(prompt, instrumental, sections),
      model_id: MUSIC_MODEL,
    });
  }

  /** A short sound effect; without `seconds` the provider picks the length. */
  soundEffect(credentials: ElevenLabsCredentials, prompt: string, seconds: number | null): Promise<Buffer> {
    return this.audio(credentials, '/v1/sound-generation?output_format=mp3_44100_128', {
      text: prompt,
      ...(seconds === null ? {} : { duration_seconds: seconds }),
      prompt_influence: SOUND_EFFECT_PROMPT_INFLUENCE,
    });
  }

  async cloneVoice(credentials: ElevenLabsCredentials, name: string, samples: readonly VoiceSample[]): Promise<string> {
    const form = new FormData();
    form.append('name', name);
    for (const sample of samples) {
      form.append('files', new Blob([new Uint8Array(sample.bytes)], { type: sample.mimeType }), sample.fileName);
    }
    const body = await this.json(credentials, '/v1/voices/add', { method: 'POST', body: form });
    return parseCreatedVoiceId(body);
  }

  /** Designs a voice from a description and saves the first preview as a new voice. */
  async designVoice(credentials: ElevenLabsCredentials, name: string, description: string): Promise<string> {
    const designed = await this.json(credentials, '/v1/text-to-voice/design', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice_description: description, auto_generate_text: true }),
    });
    const created = await this.json(credentials, '/v1/text-to-voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        voice_name: name,
        voice_description: description,
        generated_voice_id: parseDesignedVoiceId(designed),
      }),
    });
    return parseCreatedVoiceId(created);
  }

  private async audio(credentials: ElevenLabsCredentials, path: string, payload: object): Promise<Buffer> {
    const response = await this.send(credentials, path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify(payload),
    }, LONG_TIMEOUT_MS);
    return Buffer.from(await response.arrayBuffer());
  }

  private async json(
    credentials: ElevenLabsCredentials,
    path: string,
    init: RequestInit,
    timeoutMs = SHORT_TIMEOUT_MS,
  ): Promise<unknown> {
    const response = await this.send(credentials, path, init, timeoutMs);
    return response.json().catch(() => null);
  }

  private async send(
    credentials: ElevenLabsCredentials,
    path: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('xi-api-key', credentials.apiKey);
    const response = await this.fetchImpl(`${credentials.baseUrl.replace(/\/$/, '')}${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new ElevenLabsRequestError(`ElevenLabs rechazó el pedido (${response.status}).`);
    }
    return response;
  }
}
