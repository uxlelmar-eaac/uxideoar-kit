/**
 * Mouth shapes per frame from the scene's narration slice. Rhubarb Lip Sync
 * (MIT, phonetic recogniser, works for Spanish) when its binary is
 * installed; otherwise the shape follows the loudness and brightness of the
 * voice, which still reads as speech on a cartoon mouth.
 *
 * Shapes follow Rhubarb: A closed (m, b, p), B teeth (s, t, k), C open,
 * D wide open, E rounded, F puckered, G teeth on lip (f, v), H tongue (l),
 * X rest.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const VISEMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'] as const;
export type Viseme = (typeof VISEMES)[number];

export interface PcmAudio {
  readonly sampleRate: number;
  readonly samples: Float32Array;
}

/** Reads a PCM WAV (8, 16 or 32-bit integer, any channel count) down to mono floats. */
export const parseWav = (buffer: Buffer): PcmAudio | null => {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null;
  let offset = 12;
  let format: { channels: number; sampleRate: number; bits: number; code: number } | null = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      format = {
        code: buffer.readUInt16LE(body),
        channels: buffer.readUInt16LE(body + 2),
        sampleRate: buffer.readUInt32LE(body + 4),
        bits: buffer.readUInt16LE(body + 14),
      };
    } else if (id === 'data' && format) {
      if (format.code !== 1 && format.code !== 0xfffe) return null;
      const bytes = format.bits / 8;
      const end = Math.min(buffer.length, body + size);
      const frames = Math.floor((end - body) / (bytes * format.channels));
      const samples = new Float32Array(frames);
      for (let frame = 0; frame < frames; frame += 1) {
        let sum = 0;
        for (let channel = 0; channel < format.channels; channel += 1) {
          const at = body + (frame * format.channels + channel) * bytes;
          sum +=
            bytes === 2 ? buffer.readInt16LE(at) / 32768 : bytes === 1 ? (buffer.readUInt8(at) - 128) / 128 : buffer.readInt32LE(at) / 2147483648;
        }
        samples[frame] = sum / format.channels;
      }
      return { sampleRate: format.sampleRate, samples };
    }
    offset = body + size + (size % 2);
  }
  return null;
};

const percentile = (values: number[], p: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
};

/** Holds every shape at least `minRun` frames so the mouth does not flicker. */
export const smoothVisemes = (track: Viseme[], minRun = 2): Viseme[] => {
  const out = [...track];
  let index = 0;
  while (index < out.length) {
    let end = index;
    while (end + 1 < out.length && out[end + 1] === out[index]) end += 1;
    if (end - index + 1 < minRun && index > 0) {
      for (let at = index; at <= end; at += 1) out[at] = out[index - 1];
    }
    index = end + 1;
  }
  return out;
};

/** Loudness and zero crossings per frame mapped to shapes. */
export const energyVisemes = (audio: PcmAudio, fps: number, frameCount: number): Viseme[] => {
  const window = Math.max(1, Math.round(audio.sampleRate / fps));
  const stats = Array.from({ length: frameCount }, (_, frame) => {
    const start = frame * window;
    const end = Math.min(audio.samples.length, start + window);
    if (start >= end) return { level: 0, crossings: 0 };
    let energy = 0;
    let crossings = 0;
    for (let at = start; at < end; at += 1) {
      energy += audio.samples[at] ** 2;
      if (at > start && audio.samples[at] >= 0 !== audio.samples[at - 1] >= 0) crossings += 1;
    }
    return { level: Math.sqrt(energy / (end - start)), crossings: crossings / (end - start) };
  });
  const loud = percentile(stats.map((stat) => stat.level).filter((level) => level > 0.002), 0.95) || 1;
  const track = stats.map(({ level, crossings }, frame): Viseme => {
    const norm = level / loud;
    if (norm < 0.1) return 'X';
    if (crossings > 0.28 && norm < 0.7) return frame % 3 === 0 ? 'G' : 'B';
    if (norm < 0.28) return frame % 4 === 0 ? 'A' : 'B';
    if (norm < 0.55) return (['C', 'E', 'H'] as const)[Math.floor(frame / 3) % 3];
    return (['D', 'C', 'F', 'D'] as const)[Math.floor(frame / 2) % 4];
  });
  return smoothVisemes(track);
};

export const rhubarbPath = (): string => process.env.RHUBARB_PATH?.trim() || 'rhubarb';

let rhubarbChecked: boolean | null = null;
export const hasRhubarb = (): boolean => {
  if (rhubarbChecked === null) {
    rhubarbChecked = spawnSync(rhubarbPath(), ['--version'], { stdio: 'ignore', timeout: 5000 }).status === 0;
  }
  return rhubarbChecked;
};

interface MouthCue {
  readonly start: number;
  readonly end: number;
  readonly value: string;
}

export const cuesToVisemes = (cues: readonly MouthCue[], fps: number, frameCount: number): Viseme[] =>
  Array.from({ length: frameCount }, (_, frame) => {
    const t = (frame + 0.5) / fps;
    const cue = cues.find((item) => t >= item.start && t < item.end);
    return cue && (VISEMES as readonly string[]).includes(cue.value) ? (cue.value as Viseme) : 'X';
  });

const runRhubarb = async (wav: Buffer, fps: number, frameCount: number): Promise<Viseme[]> => {
  const folder = await mkdtemp(join(tmpdir(), 'rhubarb-'));
  try {
    const input = join(folder, 'voice.wav');
    const output = join(folder, 'cues.json');
    await writeFile(input, wav);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(rhubarbPath(), ['-q', '-r', 'phonetic', '-f', 'json', '--extendedShapes', 'GHX', '-o', output, input], { stdio: 'ignore' });
      const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
      child.on('error', reject);
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`rhubarb exited with ${code}`));
      });
    });
    const parsed = JSON.parse(await readFile(output, 'utf8')) as { mouthCues?: MouthCue[] };
    return cuesToVisemes(parsed.mouthCues ?? [], fps, frameCount);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

/** One shape per frame; all `X` when the scene has no voice. */
export const mouthTrack = async (wav: Buffer | null, fps: number, frameCount: number): Promise<Viseme[]> => {
  if (wav === null) return Array.from({ length: frameCount }, () => 'X');
  if (hasRhubarb()) {
    try {
      return await runRhubarb(wav, fps, frameCount);
    } catch (error) {
      console.warn(`rhubarb failed, using loudness: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const audio = parseWav(wav);
  return audio === null ? Array.from({ length: frameCount }, () => 'X') : energyVisemes(audio, fps, frameCount);
};
