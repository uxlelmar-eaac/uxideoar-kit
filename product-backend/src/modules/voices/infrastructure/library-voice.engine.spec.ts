import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as voiceAudio from './voice-audio';
import {
  CLONE_ENGINE_UNAVAILABLE,
  LibraryVoiceEngine,
} from './library-voice.engine';

jest.mock('./voice-audio', () => ({
  ...jest.requireActual<typeof import('./voice-audio')>('./voice-audio'),
  adjustVoice: jest.fn((_input: string, output: string) =>
    jest
      .requireActual<typeof import('node:fs/promises')>('node:fs/promises')
      .writeFile(output, 'mp3'),
  ),
}));
jest.mock('../../render/infrastructure/edge-tts.voice-engine', () => ({
  ...jest.requireActual<
    typeof import('../../render/infrastructure/edge-tts.voice-engine')
  >('../../render/infrastructure/edge-tts.voice-engine'),
  probeAudioDuration: jest.fn(() => Promise.resolve(2.5)),
}));

const adjustVoice = jest.mocked(voiceAudio.adjustVoice);

const ID = '0b9c2a64-1f7e-4d55-9a1c-3c1f6c0e8a11';
const row = (extra: Record<string, unknown>) => ({
  id: ID,
  engine: 'edge',
  baseVoiceId: 'es-MX-DaliaNeural',
  referencePath: null,
  pitchSemitones: -4,
  speed: 1.25,
  timbreSemitones: 0,
  updatedAt: new Date(1_700_000_000_000),
  ...extra,
});

const setup = async (
  profile: Record<string, unknown> | null,
  cloneState = 'up',
) => {
  const folder = await mkdtemp(join(tmpdir(), 'voice-engine-'));
  process.env.VOICE_LIBRARY_DIR = folder;
  const edge = {
    synthesize: jest.fn(
      async (request: { outputPath: string; voiceId?: string | null }) => {
        await writeFile(request.outputPath, 'edge');
        return {
          audioPath: request.outputPath,
          durationSeconds: 1,
          voiceId: request.voiceId ?? 'es-MX-JorgeNeural',
        };
      },
    ),
  };
  const prisma = {
    voiceProfile: { findFirst: jest.fn(() => Promise.resolve(profile)) },
  };
  const clone = {
    status: jest.fn(() => Promise.resolve({ state: cloneState })),
    synthesize: jest.fn(() => Promise.resolve(Buffer.from('RIFFwav'))),
  };
  const engine = new LibraryVoiceEngine(
    edge as never,
    prisma as never,
    clone as never,
  );
  return { engine, edge, prisma, clone, folder };
};

describe('LibraryVoiceEngine', () => {
  beforeEach(() => adjustVoice.mockClear());

  it('sends catalog voices straight to edge-tts', async () => {
    const { engine, edge, prisma, folder } = await setup(null);
    await engine.synthesize({
      text: 'Hola',
      outputPath: join(folder, 'a.mp3'),
      voiceId: 'es-ES-AlvaroNeural',
    });
    expect(edge.synthesize).toHaveBeenCalledWith(
      expect.objectContaining({ voiceId: 'es-ES-AlvaroNeural' }),
    );
    expect(prisma.voiceProfile.findFirst).not.toHaveBeenCalled();
  });

  it('reads a library preset with its base voice and applies its settings for the owner', async () => {
    const { engine, edge, prisma, folder } = await setup(row({}));
    const result = await engine.synthesize({
      text: 'Hola',
      outputPath: join(folder, 'b.mp3'),
      voiceId: `lib:${ID}`,
      ownerId: 7,
    });
    expect(prisma.voiceProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ID, ownerId: 7 } }),
    );
    expect(edge.synthesize).toHaveBeenCalledWith(
      expect.objectContaining({ voiceId: 'es-MX-DaliaNeural' }),
    );
    expect(adjustVoice).toHaveBeenCalledWith(
      expect.any(String),
      join(folder, 'b.mp3'),
      expect.objectContaining({ pitchSemitones: -4, speed: 1.25 }),
    );
    expect(result).toEqual({
      audioPath: join(folder, 'b.mp3'),
      durationSeconds: 2.5,
      voiceId: `lib:${ID}`,
    });
    expect(await engine.voiceTag(`lib:${ID}`, 7)).toBe(
      `lib:${ID}@1700000000000`,
    );
  });

  it('falls back to the default voice when the library voice is not the owner’s', async () => {
    const { engine, edge, folder } = await setup(null);
    await engine.synthesize({
      text: 'Hola',
      outputPath: join(folder, 'c.mp3'),
      voiceId: `lib:${ID}`,
      ownerId: 9,
    });
    expect(edge.synthesize).toHaveBeenCalledWith(
      expect.objectContaining({ voiceId: null }),
    );
  });

  it('clones once per text and reuses the take when only the sliders change', async () => {
    const { engine, clone, folder } = await setup(
      row({ engine: 'clone', baseVoiceId: null, referencePath: 'ref.wav' }),
    );
    await writeFile(join(folder, 'ref.wav'), 'reference');
    const request = { text: 'Hola', voiceId: `lib:${ID}`, ownerId: 7 };
    await engine.synthesize({ ...request, outputPath: join(folder, 'd.mp3') });
    await engine.speak(
      row({ engine: 'clone', referencePath: 'ref.wav' }),
      { pitchSemitones: 3, speed: 1, timbreSemitones: 2 },
      { ...request, outputPath: join(folder, 'e.mp3') },
    );
    expect(clone.synthesize).toHaveBeenCalledTimes(1);
    expect(adjustVoice).toHaveBeenCalledTimes(2);
  });

  it('explains when the cloning engine is off', async () => {
    const { engine, folder } = await setup(
      row({ engine: 'clone', referencePath: 'ref.wav' }),
      'off',
    );
    await expect(
      engine.synthesize({
        text: 'Otra frase',
        outputPath: join(folder, 'f.mp3'),
        voiceId: `lib:${ID}`,
      }),
    ).rejects.toThrow(CLONE_ENGINE_UNAVAILABLE);
  });
});
