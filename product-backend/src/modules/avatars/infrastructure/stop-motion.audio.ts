import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  cuesToVisemes,
  energyVisemes,
  parseWav,
  type MouthCue,
  type PcmAudio,
  type Viseme,
} from '../domain/stop-motion.visemes';

const run = promisify(execFile);

export interface VideoProbe {
  readonly width: number;
  readonly height: number;
  readonly duration: number;
  readonly hasAudio: boolean;
}

export interface MouthTrack {
  readonly fps: number;
  readonly duration: number;
  readonly source: 'rhubarb' | 'energy' | 'silent';
  readonly visemes: Viseme[];
  /** Loudness per tick, 0 to 1, for the timeline waveform. */
  readonly peaks: number[];
}

interface ProbeJson {
  streams?: { codec_type?: string; width?: number; height?: number }[];
  format?: { duration?: string };
}

export const probeVideo = async (path: string): Promise<VideoProbe> => {
  const { stdout } = await run(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,width,height:format=duration',
      '-of',
      'json',
      path,
    ],
    { maxBuffer: 1 << 20 },
  );
  const parsed = JSON.parse(stdout) as ProbeJson;
  const video = parsed.streams?.find(stream => stream.codec_type === 'video');
  return {
    width: video?.width ?? 0,
    height: video?.height ?? 0,
    duration: Number(parsed.format?.duration ?? 0),
    hasAudio: Boolean(
      parsed.streams?.some(stream => stream.codec_type === 'audio'),
    ),
  };
};

/** Mono 16 kHz WAV of the video's audio. */
export const extractVoiceWav = async (path: string): Promise<Buffer> => {
  const { stdout } = await run(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      path,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-f',
      'wav',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBuffer: 1 << 29 },
  );
  return stdout;
};

const runRhubarb = async (binary: string, wav: Buffer): Promise<MouthCue[]> => {
  const folder = await mkdtemp(join(tmpdir(), 'avatar-rhubarb-'));
  try {
    const input = join(folder, 'voice.wav');
    const output = join(folder, 'cues.json');
    await writeFile(input, wav);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        binary,
        [
          '-q',
          '-r',
          'phonetic',
          '-f',
          'json',
          '--extendedShapes',
          'GHX',
          '-o',
          output,
          input,
        ],
        { stdio: 'ignore' },
      );
      const timer = setTimeout(() => child.kill('SIGKILL'), 300_000);
      child.on('error', reject);
      child.on('close', code => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`rhubarb exited with ${code}`));
      });
    });
    const parsed = JSON.parse(await readFile(output, 'utf8')) as {
      mouthCues?: MouthCue[];
    };
    return parsed.mouthCues ?? [];
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

const peaksOf = (audio: PcmAudio, fps: number, ticks: number): number[] => {
  const window = Math.max(1, Math.round(audio.sampleRate / fps));
  const levels = Array.from({ length: ticks }, (_, tick) => {
    let peak = 0;
    const end = Math.min(audio.samples.length, (tick + 1) * window);
    for (let at = tick * window; at < end; at += 1)
      peak = Math.max(peak, Math.abs(audio.samples[at]));
    return peak;
  });
  const top = Math.max(...levels, 1e-6);
  return levels.map(level => Math.round((level / top) * 100) / 100);
};

/**
 * Mouth track of a finished video's narration: Rhubarb when `RHUBARB_PATH`
 * points at its binary, otherwise the loudness of the voice.
 */
export const mouthTrackOf = async (
  path: string,
  probe: VideoProbe,
  fps: number,
): Promise<MouthTrack> => {
  const ticks = Math.max(1, Math.ceil(probe.duration * fps - 1e-6));
  const silent: MouthTrack = {
    fps,
    duration: probe.duration,
    source: 'silent',
    visemes: Array<Viseme>(ticks).fill('X'),
    peaks: Array<number>(ticks).fill(0),
  };
  if (!probe.hasAudio) return silent;
  const wav = await extractVoiceWav(path);
  const audio = parseWav(wav);
  if (!audio) return silent;
  const peaks = peaksOf(audio, fps, ticks);
  const rhubarb = process.env.RHUBARB_PATH?.trim();
  if (rhubarb) {
    const cues = await runRhubarb(rhubarb, wav).catch(() => null);
    if (cues)
      return {
        fps,
        duration: probe.duration,
        source: 'rhubarb',
        visemes: cuesToVisemes(cues, fps, ticks),
        peaks,
      };
  }
  return {
    fps,
    duration: probe.duration,
    source: 'energy',
    visemes: energyVisemes(audio, fps, ticks),
    peaks,
  };
};
