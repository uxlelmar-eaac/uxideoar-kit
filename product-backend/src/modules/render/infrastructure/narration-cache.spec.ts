import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { VoiceRequest } from './edge-tts.voice-engine';
import { synthesizeWithCache } from './narration-cache';

const voiceEngineThatWrites = () =>
  jest.fn(async (request: VoiceRequest) => {
    await writeFile(request.outputPath, `audio:${request.text}`);
    if (request.subtitlesPath)
      await writeFile(
        request.subtitlesPath,
        '1\n00:00:00,000 --> 00:00:01,000\nHola\n',
      );
    return { audioPath: request.outputPath, durationSeconds: 1, voiceId: 'v' };
  });

const jobFolder = async (root: string, jobId: string): Promise<string> => {
  const directory = join(root, jobId);
  await mkdir(directory, { recursive: true });
  return directory;
};

describe('synthesizeWithCache', () => {
  it('reads the voice once and copies it into the job that retries', async () => {
    const root = await mkdtemp(join(tmpdir(), 'voice-cache-'));
    const synthesize = voiceEngineThatWrites();
    const engine = { synthesize };
    const request = { text: 'Hola mundo', voiceId: 'v', ownerId: 7 };

    const failedJob = await jobFolder(root, 'job-failed');
    const first = await synthesizeWithCache(
      engine,
      { ...request, outputPath: join(failedJob, 'narration.mp3') },
      failedJob,
    );
    expect(first.isReused).toBe(false);

    const retryJob = await jobFolder(root, 'job-retry');
    const second = await synthesizeWithCache(
      engine,
      { ...request, outputPath: join(retryJob, 'narration.mp3') },
      retryJob,
    );
    expect(second.isReused).toBe(true);
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(await readFile(second.audioPath, 'utf8')).toBe('audio:Hola mundo');
    expect(await readFile(second.subtitlesPath, 'utf8')).toContain('Hola');
  });

  it('reads again when the text or the voice change', async () => {
    const root = await mkdtemp(join(tmpdir(), 'voice-cache-'));
    const synthesize = voiceEngineThatWrites();
    const engine = { synthesize };
    const job = await jobFolder(root, 'job');
    const outputPath = join(job, 'narration.mp3');
    await synthesizeWithCache(
      engine,
      { text: 'Hola', voiceId: 'v', outputPath },
      job,
    );
    await synthesizeWithCache(
      engine,
      { text: 'Hola otra vez', voiceId: 'v', outputPath },
      job,
    );
    await synthesizeWithCache(
      engine,
      { text: 'Hola', voiceId: 'w', outputPath },
      job,
    );
    expect(synthesize).toHaveBeenCalledTimes(3);
  });

  it('keys library voices on their tag, so a retuned voice reads again', async () => {
    const root = await mkdtemp(join(tmpdir(), 'voice-cache-'));
    const synthesize = voiceEngineThatWrites();
    let tag = 'library-1@pitch0';
    const engine = { synthesize, voiceTag: () => Promise.resolve(tag) };
    const job = await jobFolder(root, 'job');
    const outputPath = join(job, 'narration.mp3');
    await synthesizeWithCache(
      engine,
      { text: 'Hola', voiceId: 'library-1', outputPath },
      job,
    );
    await synthesizeWithCache(
      engine,
      { text: 'Hola', voiceId: 'library-1', outputPath },
      job,
    );
    tag = 'library-1@pitch2';
    await synthesizeWithCache(
      engine,
      { text: 'Hola', voiceId: 'library-1', outputPath },
      job,
    );
    expect(synthesize).toHaveBeenCalledTimes(2);
  });

  it('still narrates when the engine leaves nothing to cache', async () => {
    const root = await mkdtemp(join(tmpdir(), 'voice-cache-'));
    const synthesize = jest.fn((request: VoiceRequest) =>
      Promise.resolve({
        audioPath: request.outputPath,
        durationSeconds: 1,
        voiceId: 'v',
      }),
    );
    const job = await jobFolder(root, 'job');
    const voice = await synthesizeWithCache(
      { synthesize },
      { text: 'Hola', outputPath: join(job, 'n.mp3') },
      job,
    );
    expect(voice.isReused).toBe(false);
    await synthesizeWithCache(
      { synthesize },
      { text: 'Hola', outputPath: join(job, 'n.mp3') },
      job,
    );
    expect(synthesize).toHaveBeenCalledTimes(2);
  });
});
