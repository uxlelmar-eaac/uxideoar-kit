import { join } from 'node:path';
import { rendersDir } from '../../../common/infrastructure/object-storage/storage-paths';
import {
  probeAudioDuration,
  runCommandWithSpawn,
  type CommandRunner,
} from '../../render/infrastructure/edge-tts.voice-engine';
import {
  CLONE_SAMPLE_MAX_SECONDS,
  voiceAdjustFilter,
  type VoiceAdjustments,
} from '../domain/voice-profile';

/** Chatterbox and edge-tts both speak at 24 kHz. */
export const VOICE_SAMPLE_RATE = 24_000;

/** Where saved voices keep their reference clip and cloned takes, outside the repository. */
export const voiceLibraryDir = (): string =>
  process.env.VOICE_LIBRARY_DIR ?? join(rendersDir(), '_voice-library');

let rubberbandProbe: Promise<boolean> | null = null;

/** Whether this FFmpeg build has Rubber Band (formant-preserving pitch shift). */
export const hasRubberband = (
  run: CommandRunner = runCommandWithSpawn,
): Promise<boolean> => {
  rubberbandProbe ??= run('ffmpeg', ['-hide_banner', '-filters'])
    .then(filters => /\brubberband\b/.test(filters))
    .catch(() => false);
  return rubberbandProbe;
};

const encodeArgs = (outputPath: string): string[] =>
  outputPath.endsWith('.mp3')
    ? ['-c:a', 'libmp3lame', '-q:a', '3']
    : ['-c:a', 'pcm_s16le'];

/**
 * The speaker sample as a clean mono 24 kHz WAV: leading silence cut,
 * loudness evened, at most CLONE_SAMPLE_MAX_SECONDS. Returns its length.
 */
export async function normalizeReference(
  inputPath: string,
  outputPath: string,
  run: CommandRunner = runCommandWithSpawn,
): Promise<number> {
  await run('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    inputPath,
    '-af',
    'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-2',
    '-ac',
    '1',
    '-ar',
    String(VOICE_SAMPLE_RATE),
    '-t',
    String(CLONE_SAMPLE_MAX_SECONDS),
    '-c:a',
    'pcm_s16le',
    outputPath,
  ]);
  return probeAudioDuration(outputPath, run);
}

/** Applies pitch, speed and timbre (or only converts when they are neutral). */
export async function adjustVoice(
  inputPath: string,
  outputPath: string,
  adjustments: VoiceAdjustments,
  run: CommandRunner = runCommandWithSpawn,
): Promise<void> {
  const filter = voiceAdjustFilter(
    adjustments,
    VOICE_SAMPLE_RATE,
    await hasRubberband(run),
  );
  await run('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    inputPath,
    '-af',
    filter
      ? `aresample=${VOICE_SAMPLE_RATE},${filter}`
      : `aresample=${VOICE_SAMPLE_RATE}`,
    '-ac',
    '1',
    ...encodeArgs(outputPath),
    outputPath,
  ]);
}

/**
 * A browser recording (WebM/Ogg Opus, MP4 AAC, WAV or MP3) as a mono 44.1 kHz MP3 for the
 * library. The duration is read from the result: Chrome's WebM carries none.
 */
export async function transcodeRecording(
  inputPath: string,
  outputPath: string,
  run: CommandRunner = runCommandWithSpawn,
): Promise<number> {
  await run('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    inputPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '44100',
    '-c:a',
    'libmp3lame',
    '-q:a',
    '3',
    outputPath,
  ]);
  return probeAudioDuration(outputPath, run);
}
