/**
 * Mouth shapes for the stop-motion layer, ported from the motion sidecar's
 * lipsync so the backend can build the track on its own (CPU, no sidecar).
 *
 * Shapes follow Rhubarb: A closed (m, b, p), B teeth (s, t, k), C open,
 * D wide open, E rounded, F puckered, G teeth on lip (f, v), H tongue (l),
 * X rest. The set has six mouths, A to F; G, H and X borrow the closest one.
 */
export const VISEMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'] as const;
export type Viseme = (typeof VISEMES)[number];

export interface PcmAudio {
  readonly sampleRate: number;
  readonly samples: Float32Array;
}

export interface MouthCue {
  readonly start: number;
  readonly end: number;
  readonly value: string;
}

/** Mouth shot used for each viseme (G looks like B, H like C, rest is closed). */
export const VISEME_SLOT: Readonly<Record<Viseme, string>> = {
  A: 'mouth_A',
  B: 'mouth_B',
  C: 'mouth_C',
  D: 'mouth_D',
  E: 'mouth_E',
  F: 'mouth_F',
  G: 'mouth_B',
  H: 'mouth_C',
  X: 'mouth_A',
};

/** Visemes during which the mouth reads as open (used for 3/4 angles). */
export const OPEN_VISEMES: ReadonlySet<Viseme> = new Set(['C', 'D', 'E', 'H']);

/** Visemes during which a blink does not fight the mouth. */
export const CLOSED_VISEMES: ReadonlySet<Viseme> = new Set(['A', 'X']);

const sampleAt = (buffer: Buffer, at: number, bytes: number): number => {
  if (bytes === 2) return buffer.readInt16LE(at) / 32768;
  if (bytes === 1) return (buffer.readUInt8(at) - 128) / 128;
  return buffer.readInt32LE(at) / 2147483648;
};

/** Reads a PCM WAV (8, 16 or 32-bit integer, any channel count) down to mono floats. */
export const parseWav = (buffer: Buffer): PcmAudio | null => {
  if (
    buffer.length < 44 ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WAVE'
  )
    return null;
  let offset = 12;
  let format: { channels: number; sampleRate: number; bits: number } | null =
    null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      const code = buffer.readUInt16LE(body);
      if (code !== 1 && code !== 0xfffe) return null;
      format = {
        channels: buffer.readUInt16LE(body + 2),
        sampleRate: buffer.readUInt32LE(body + 4),
        bits: buffer.readUInt16LE(body + 14),
      };
    } else if (id === 'data' && format) {
      const bytes = format.bits / 8;
      // ffmpeg writes 0xFFFFFFFF as the size when it streams to a pipe.
      const end = Math.min(buffer.length, body + size);
      const frames = Math.floor((end - body) / (bytes * format.channels));
      const samples = new Float32Array(frames);
      for (let frame = 0; frame < frames; frame += 1) {
        let sum = 0;
        for (let channel = 0; channel < format.channels; channel += 1) {
          sum += sampleAt(
            buffer,
            body + (frame * format.channels + channel) * bytes,
            bytes,
          );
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
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0
  );
};

/** Holds every shape at least `minRun` ticks so the mouth does not flicker. */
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

interface TickStats {
  readonly level: number;
  readonly crossings: number;
}

const tickStats = (audio: PcmAudio, start: number, end: number): TickStats => {
  if (start >= end) return { level: 0, crossings: 0 };
  let energy = 0;
  let crossings = 0;
  for (let at = start; at < end; at += 1) {
    energy += audio.samples[at] ** 2;
    if (at > start && audio.samples[at] >= 0 !== audio.samples[at - 1] >= 0)
      crossings += 1;
  }
  return {
    level: Math.sqrt(energy / (end - start)),
    crossings: crossings / (end - start),
  };
};

const shapeFor = (norm: number, crossings: number, tick: number): Viseme => {
  if (norm < 0.1) return 'X';
  if (crossings > 0.28 && norm < 0.7) return tick % 3 === 0 ? 'G' : 'B';
  if (norm < 0.28) return tick % 4 === 0 ? 'A' : 'B';
  if (norm < 0.55) return (['C', 'E', 'H'] as const)[Math.floor(tick / 3) % 3];
  return (['D', 'C', 'F', 'D'] as const)[Math.floor(tick / 2) % 4];
};

/** Loudness and zero crossings per tick mapped to shapes (no Rhubarb). */
export const energyVisemes = (
  audio: PcmAudio,
  fps: number,
  tickCount: number,
): Viseme[] => {
  const window = Math.max(1, Math.round(audio.sampleRate / fps));
  const stats = Array.from({ length: tickCount }, (_, tick) =>
    tickStats(
      audio,
      tick * window,
      Math.min(audio.samples.length, (tick + 1) * window),
    ),
  );
  const loud =
    percentile(
      stats.map(stat => stat.level).filter(level => level > 0.002),
      0.95,
    ) || 1;
  return smoothVisemes(
    stats.map(({ level, crossings }, tick) =>
      shapeFor(level / loud, crossings, tick),
    ),
  );
};

/** Rhubarb cues sampled at the middle of each tick. */
export const cuesToVisemes = (
  cues: readonly MouthCue[],
  fps: number,
  tickCount: number,
): Viseme[] =>
  Array.from({ length: tickCount }, (_, tick) => {
    const t = (tick + 0.5) / fps;
    const cue = cues.find(item => t >= item.start && t < item.end);
    return cue && (VISEMES as readonly string[]).includes(cue.value)
      ? (cue.value as Viseme)
      : 'X';
  });
