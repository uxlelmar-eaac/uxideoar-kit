/**
 * ffmpeg arguments for the workshop mix: the voice stem (takes placed on the
 * timeline), the background stem (music and effects) and a preview with both.
 * Pure, so the filter graphs are tested without running ffmpeg.
 */

const SAMPLE_FORMAT = 'aformat=sample_rates=44100:channel_layouts=stereo';
const MP3_OUTPUT = ['-c:a', 'libmp3lame', '-b:a', '192k'];
/** The same ducking the render applies, so the preview sounds like the video. */
export const DUCKING_FILTER = 'sidechaincompress=threshold=0.05:ratio=8:attack=20:release=250';

const seconds = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(3);
const gain = (value: number): string => value.toFixed(3);

const mixLabels = (labels: readonly string[], output: string): string =>
  labels.length === 1
    ? `${labels[0]}anull[${output}]`
    : `${labels.join('')}amix=inputs=${labels.length}:normalize=0:dropout_transition=0:duration=longest[${output}]`;

export interface PlacedClip {
  readonly path: string;
  readonly startMs: number;
  readonly gain?: number;
}

export function buildVoiceStemArgs(params: {
  takes: readonly PlacedClip[];
  voiceGain: number;
  lengthMs: number;
  outputPath: string;
}): string[] {
  const args = ['-y'];
  const filters: string[] = [];
  params.takes.forEach((take, index) => {
    args.push('-i', take.path);
    const delay = Math.round(take.startMs);
    filters.push(`[${index}:a]${SAMPLE_FORMAT},adelay=${delay}:all=1[t${index}]`);
  });
  filters.push(mixLabels(params.takes.map((_, index) => `[t${index}]`), 'joined'));
  filters.push(`[joined]volume=${gain(params.voiceGain)},apad,atrim=0:${seconds(params.lengthMs)}[out]`);
  return [...args, '-filter_complex', filters.join(';'), '-map', '[out]', ...MP3_OUTPUT, params.outputPath];
}

/** Null when there is neither music nor an effect: the video then has no background. */
export function buildBedStemArgs(params: {
  musicPath: string | null;
  effects: readonly PlacedClip[];
  musicGain: number;
  sfxGain: number;
  fadeInMs: number;
  fadeOutMs: number;
  lengthMs: number;
  outputPath: string;
}): string[] | null {
  if (params.musicPath === null && params.effects.length === 0) return null;
  const args = ['-y'];
  const filters: string[] = [];
  const labels: string[] = [];
  const length = seconds(params.lengthMs);
  if (params.musicPath !== null) {
    args.push('-stream_loop', '-1', '-i', params.musicPath);
    const fadeOut = Math.min(params.fadeOutMs, params.lengthMs);
    filters.push(
      `[0:a]${SAMPLE_FORMAT},atrim=0:${length},asetpts=PTS-STARTPTS,volume=${gain(params.musicGain)}` +
        `,afade=t=in:st=0:d=${seconds(params.fadeInMs)}` +
        `,afade=t=out:st=${seconds(params.lengthMs - fadeOut)}:d=${seconds(fadeOut)}[music]`,
    );
    labels.push('[music]');
  }
  const first = params.musicPath === null ? 0 : 1;
  params.effects.forEach((effect, index) => {
    args.push('-i', effect.path);
    const level = params.sfxGain * (effect.gain ?? 1);
    filters.push(
      `[${first + index}:a]${SAMPLE_FORMAT},adelay=${Math.round(effect.startMs)}:all=1,volume=${gain(level)}[fx${index}]`,
    );
    labels.push(`[fx${index}]`);
  });
  filters.push(mixLabels(labels, 'bed'));
  filters.push(`[bed]apad,atrim=0:${length}[out]`);
  return [...args, '-filter_complex', filters.join(';'), '-map', '[out]', ...MP3_OUTPUT, params.outputPath];
}

export function buildPreviewArgs(params: {
  voicePath: string;
  bedPath: string;
  ducking: boolean;
  outputPath: string;
}): string[] {
  const graph = params.ducking
    ? `[0:a]asplit=2[voice][key];[1:a][key]${DUCKING_FILTER}[ducked];` +
      '[voice][ducked]amix=inputs=2:normalize=0:duration=first[out]'
    : '[0:a][1:a]amix=inputs=2:normalize=0:duration=first[out]';
  return [
    '-y',
    '-i',
    params.voicePath,
    '-i',
    params.bedPath,
    '-filter_complex',
    graph,
    '-map',
    '[out]',
    ...MP3_OUTPUT,
    params.outputPath,
  ];
}
