import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AssetService, type AssetView } from '../../assets/application/asset.service';
import { ASSET_KIND } from '../../assets/domain/asset';
import {
  AudioGenerationRuleViolationError,
  ELEVENLABS_PROVIDER_ID,
  assertCloneSamples,
  assertMusicRequest,
  assertNarrationText,
  assertSoundEffectPrompt,
  assertVoiceDescription,
  assertVoiceName,
  audioAssetName,
  type CompositionSection,
  type NarrationVoiceSettings,
  type ProviderVoice,
  type TimedSpeech,
} from '../domain/audio-generation';
import { AiConnectionRepository } from '../infrastructure/ai-connection.repository';
import {
  ElevenLabsClient,
  ElevenLabsRequestError,
  type ElevenLabsCredentials,
  type VoiceSample,
} from '../infrastructure/elevenlabs.client';
import { SecretCipher } from '../infrastructure/secret-cipher';

const NOT_CONNECTED = 'Conecta tu clave de ElevenLabs en Conexiones de IA para usar voces y música.';
const AUDIO_KIND = ASSET_KIND.AUDIO;

/** Spends the user's own ElevenLabs key: voices, narration, cloning and music. */
@Injectable()
export class AudioGenerationService {
  constructor(
    private readonly connections: AiConnectionRepository,
    private readonly cipher: SecretCipher,
    private readonly assets: AssetService,
    private readonly client: ElevenLabsClient,
  ) {}

  async voices(userId: number): Promise<ProviderVoice[]> {
    const credentials = await this.credentials(userId);
    return this.call(() => this.client.listVoices(credentials));
  }

  async narrate(userId: number, voiceId: string, text: string): Promise<AssetView> {
    const narration = this.validated(() => assertNarrationText(text));
    const credentials = await this.credentials(userId);
    const bytes = await this.call(() => this.client.narrate(credentials, voiceId, narration));
    return this.assets.store(userId, bytes, audioAssetName('narracion', narration), {
      origin: 'voice',
      prompt: narration,
    });
  }

  async composeMusic(
    userId: number,
    prompt: string,
    seconds: number,
    instrumental: boolean,
  ): Promise<AssetView> {
    const request = this.validated(() => assertMusicRequest(prompt, seconds));
    const credentials = await this.credentials(userId);
    const bytes = await this.call(() =>
      this.client.composeMusic(credentials, request.prompt, request.lengthMs, instrumental),
    );
    return this.assets.store(userId, bytes, audioAssetName('musica', request.prompt), {
      origin: 'music',
      prompt: request.prompt,
    });
  }

  /** One workshop take: the narration in the library plus its character timings. */
  async narrateTimed(
    userId: number,
    voiceId: string,
    text: string,
    settings: NarrationVoiceSettings,
    assetLabel: string,
  ): Promise<{ asset: AssetView; speech: Omit<TimedSpeech, 'bytes'> }> {
    const narration = this.validated(() => assertNarrationText(text));
    const credentials = await this.credentials(userId);
    const { bytes, ...speech } = await this.call(() =>
      this.client.narrateTimed(credentials, voiceId, narration, settings),
    );
    const asset = await this.assets.store(userId, bytes, audioAssetName('toma', assetLabel), {
      origin: 'voice',
      prompt: narration,
    });
    return { asset, speech };
  }

  async composePlannedMusic(
    userId: number,
    prompt: string,
    instrumental: boolean,
    sections: readonly CompositionSection[],
  ): Promise<AssetView> {
    const credentials = await this.credentials(userId);
    const bytes = await this.call(() => this.client.composePlannedMusic(credentials, prompt, instrumental, sections));
    return this.assets.store(userId, bytes, audioAssetName('musica', prompt || sections[0]?.label || 'pista'), {
      origin: 'music',
      prompt: prompt || sections.map((section) => section.label).join(', '),
    });
  }

  async soundEffect(userId: number, prompt: string, seconds: number | null): Promise<AssetView> {
    const description = this.validated(() => assertSoundEffectPrompt(prompt));
    const credentials = await this.credentials(userId);
    const bytes = await this.call(() => this.client.soundEffect(credentials, description, seconds));
    return this.assets.store(userId, bytes, audioAssetName('efecto', description), {
      origin: 'sfx',
      prompt: description,
    });
  }

  /** Clones a voice from audio clips the user already keeps in their library. */
  async cloneVoice(userId: number, name: string, assetIds: readonly number[]): Promise<{ voiceId: string }> {
    const voiceName = this.validated(() => assertVoiceName(name));
    const ids = this.validated(() => assertCloneSamples(assetIds));
    const credentials = await this.credentials(userId);
    const samples: VoiceSample[] = [];
    for (const id of ids) {
      const { bytes, record } = await this.assets.content(userId, id);
      if (record.kind !== AUDIO_KIND) {
        throw new BadRequestException({ code: 'clone_samples', message: 'Solo se pueden clonar voces desde audios.' });
      }
      samples.push({ bytes, fileName: record.name, mimeType: record.mimeType });
    }
    const voiceId = await this.call(() => this.client.cloneVoice(credentials, voiceName, samples));
    return { voiceId };
  }

  async designVoice(userId: number, name: string, description: string): Promise<{ voiceId: string }> {
    const voiceName = this.validated(() => assertVoiceName(name));
    const brief = this.validated(() => assertVoiceDescription(description));
    const credentials = await this.credentials(userId);
    const voiceId = await this.call(() => this.client.designVoice(credentials, voiceName, brief));
    return { voiceId };
  }

  private async credentials(userId: number): Promise<ElevenLabsCredentials> {
    const row = await this.connections.findForUser(userId, ELEVENLABS_PROVIDER_ID);
    if (!row?.secretCipher || row.status === 'INVALID') {
      throw new ServiceUnavailableException(NOT_CONNECTED);
    }
    return { apiKey: this.cipher.decrypt(row.secretCipher), baseUrl: row.baseUrl };
  }

  private validated<T>(check: () => T): T {
    try {
      return check();
    } catch (error) {
      if (error instanceof AudioGenerationRuleViolationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
  }

  private async call<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof ElevenLabsRequestError || error instanceof AudioGenerationRuleViolationError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }
}
