import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import {
  NARRATION_WORDS_FILE,
  firstWords,
  readNarrationWords,
} from './narration-words';
import { narrateJob } from './render-narration';
import type { VoiceEngine, VoiceRequest } from './edge-tts.voice-engine';

const SRT = `1
00:00:00,100 --> 00:00:01,100
Hola mundo

2
00:00:01,200 --> 00:00:02,000
Soy Chispa.
`;

const engineWritingSubtitles = (): VoiceEngine => ({
  synthesize: async (request: VoiceRequest) => {
    await writeFile(request.outputPath, 'mp3');
    if (request.subtitlesPath) await writeFile(request.subtitlesPath, SRT);
    return {
      audioPath: request.outputPath,
      durationSeconds: 2,
      voiceId: 'es-MX-JorgeNeural',
    };
  },
});

const job = {
  id: 'job-1',
  ownerId: 1,
  source: { voiceEnabled: true, voiceId: 'es-MX-JorgeNeural' },
} as unknown as RenderJob;
const scenes = [
  { index: 0, text: 'Hola mundo. Soy Chispa.' },
] as unknown as RenderScene[];

describe('narration word timings', () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'narration-words-'));
  });
  afterEach(() => rm(directory, { recursive: true, force: true }));

  it('keeps the words of the voice the render reads itself', async () => {
    const deps = {
      voiceEngine: engineWritingSubtitles(),
      runProcess: jest.fn(() => Promise.resolve()),
      probeDuration: () => Promise.resolve(2),
    };
    const narration = await narrateJob(deps, job, directory, scenes, null);
    expect(narration?.words?.map(word => word.text)).toEqual([
      'Hola',
      'mundo',
      'Soy',
      'Chispa.',
    ]);
    expect(narration?.words?.[0]).toMatchObject({ startMs: 100 });
    expect(narration?.words?.at(-1)).toMatchObject({ endMs: 2000 });
    const saved = await readFile(join(directory, NARRATION_WORDS_FILE), 'utf8');
    expect(JSON.parse(saved)).toHaveLength(4);
  });

  it('gives the prepass words to the render that mixes its WAV', async () => {
    await writeFile(
      join(directory, NARRATION_WORDS_FILE),
      JSON.stringify([{ text: 'Hola', startMs: 0, endMs: 300 }]),
    );
    const wav = join(directory, 'narration.wav');
    await writeFile(wav, 'wav');
    const deps = {
      voiceEngine: null,
      runProcess: jest.fn(() => Promise.resolve()),
      probeDuration: () => Promise.resolve(2),
    };
    const narration = await narrateJob(deps, job, directory, scenes, wav);
    expect(narration?.voiceId).toBe('uploaded');
    expect(narration?.words).toEqual([
      { text: 'Hola', startMs: 0, endMs: 300 },
    ]);
    expect(await readNarrationWords(join(directory, 'none'))).toBeUndefined();
  });

  it('prefers the user or audio track words over the voice ones', () => {
    const own = [{ text: 'a', startMs: 0, endMs: 1 }];
    const voice = [{ text: 'b', startMs: 0, endMs: 1 }];
    expect(firstWords(own, voice)).toBe(own);
    expect(firstWords([], voice)).toBe(voice);
    expect(firstWords(null, undefined)).toBeNull();
  });
});
