import { BadRequestException, Injectable } from '@nestjs/common';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AssetService,
  type AssetView,
} from '../../assets/application/asset.service';
import {
  assertRecordingBytes,
  assertRecordingSeconds,
  recordingAssetName,
  VoiceRecordingRuleError,
} from '../domain/voice-recording';
import { transcodeRecording } from '../infrastructure/voice-audio';

/**
 * Turns a microphone recording from any browser into an MP3 of the user's audio library, so
 * it can be listened to again and used as a cloning sample like any uploaded audio.
 */
@Injectable()
export class VoiceRecordingService {
  constructor(private readonly assets: AssetService) {}

  async store(
    ownerId: number,
    body: unknown,
    now: Date = new Date(),
  ): Promise<AssetView> {
    const { bytes, container } = this.rule(() => assertRecordingBytes(body));
    const folder = await mkdtemp(join(tmpdir(), 'uxideoar-recording-'));
    try {
      const input = join(folder, `input.${container}`);
      const output = join(folder, 'recording.mp3');
      await writeFile(input, bytes);
      let seconds: number;
      try {
        seconds = await transcodeRecording(input, output);
      } catch {
        throw new BadRequestException({
          code: 'recording_unreadable',
          message:
            'No se pudo leer la grabación. Vuelve a grabar o prueba con otro navegador.',
        });
      }
      this.rule(() => assertRecordingSeconds(seconds));
      return await this.assets.store(
        ownerId,
        await readFile(output),
        recordingAssetName(now),
        {
          origin: 'upload',
          prompt: 'Grabación de voz desde el micrófono',
        },
      );
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  private rule<T>(check: () => T): T {
    try {
      return check();
    } catch (error) {
      if (error instanceof VoiceRecordingRuleError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      }
      throw error;
    }
  }
}
