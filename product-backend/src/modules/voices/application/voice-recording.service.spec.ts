import { BadRequestException } from '@nestjs/common';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AssetService } from '../../assets/application/asset.service';
import { VoiceRecordingService } from './voice-recording.service';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const withFfmpeg = hasFfmpeg ? describe : describe.skip;

/** A tone encoded the way a browser would send it. */
const tone = (seconds: number, extension: string, codec: string[]): Buffer => {
  const folder = mkdtempSync(join(tmpdir(), 'rec-spec-'));
  try {
    const out = join(folder, `tone.${extension}`);
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=220:duration=${seconds}`,
      ...codec,
      out,
    ]);
    return readFileSync(out);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

withFfmpeg('VoiceRecordingService', () => {
  const stored: Array<{ name: string; bytes: Buffer; meta: unknown }> = [];
  const assets = {
    store: jest.fn(
      (_user: number, bytes: Buffer, name: string, meta: unknown) => {
        stored.push({ name, bytes, meta });
        return Promise.resolve({ id: 77, name, kind: 'AUDIO' });
      },
    ),
  } as unknown as AssetService;
  const service = new VoiceRecordingService(assets);

  beforeEach(() => {
    stored.length = 0;
  });

  it.each([
    ['webm', ['-c:a', 'libopus']],
    ['ogg', ['-c:a', 'libopus']],
    ['m4a', ['-c:a', 'aac']],
  ])(
    'stores a %s recording as an MP3 of the library',
    async (extension, codec) => {
      const view = await service.store(
        5,
        tone(6, extension, codec),
        new Date(2026, 10, 19, 9, 3, 7),
      );
      expect(view).toMatchObject({
        id: 77,
        name: 'grabacion-de-voz-2026-11-19-090307.mp3',
      });
      expect(stored[0].bytes.subarray(0, 3).toString('latin1')).toBe('ID3');
      expect(stored[0].meta).toMatchObject({ origin: 'upload' });
    },
  );

  it('refuses a recording shorter than 4 s', async () => {
    await expect(
      service.store(5, tone(2, 'webm', ['-c:a', 'libopus'])),
    ).rejects.toThrow(BadRequestException);
    expect(stored).toHaveLength(0);
  });

  it('refuses bytes that only look like a recording', async () => {
    const fake = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(200, 7)]);
    await expect(service.store(5, fake)).rejects.toMatchObject({
      response: { code: 'recording_unreadable' },
    });
  });
});
