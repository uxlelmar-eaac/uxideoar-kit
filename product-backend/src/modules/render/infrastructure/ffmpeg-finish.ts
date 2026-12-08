import type { ClipRange, RenderBrand, RenderQuality } from '../domain/render-finish';
import { escapeFilterPath } from './ffmpeg-captions';

export * from './ffmpeg-captions';

export type MediaProbe = (
  path: string,
) => Promise<{ durationSeconds: number; hasAudio: boolean }>;

/** Reads `ffprobe -of json` output: duration and whether there is an audio stream. */
export const parseProbeOutput = (
  stdout: string,
): { durationSeconds: number; hasAudio: boolean } => {
  try {
    const parsed = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string }>;
    };
    const duration = Number(parsed.format?.duration);
    return {
      durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : 0,
      hasAudio: (parsed.streams ?? []).some(
        stream => stream.codec_type === 'audio',
      ),
    };
  } catch {
    return { durationSeconds: 0, hasAudio: false };
  }
};

export const FFPROBE_MEDIA_ARGS = [
  '-v',
  'error',
  '-show_entries',
  'format=duration:stream=codec_type',
  '-of',
  'json',
] as const;

const LOGO_MARGIN_RATIO = 0.03;

/** Places the brand logo over `[input]`; the logo comes in at `logoIndex`. */
export const logoOverlayFilters = (params: {
  input: string;
  output: string;
  logoIndex: number;
  brand: RenderBrand;
  width: number;
}): string[] => {
  const { brand, width } = params;
  const logoWidth = Math.max(16, Math.round((width * brand.logoScale) / 2) * 2);
  const margin = Math.round(width * LOGO_MARGIN_RATIO);
  const x = brand.logoPosition.endsWith('left')
    ? `${margin}`
    : `main_w-overlay_w-${margin}`;
  const y = brand.logoPosition.startsWith('top')
    ? `${margin}`
    : `main_h-overlay_h-${margin}`;
  return [
    `[${params.logoIndex}:v]scale=${logoWidth}:-1,format=rgba,colorchannelmixer=aa=${brand.logoOpacity.toFixed(2)}[logo]`,
    `${params.input}[logo]overlay=${x}:${y}:shortest=1${params.output}`,
  ];
};

/** Frame rate and size at the end of the scene graph. */
export const qualityFilter = (
  quality: RenderQuality,
  width: number,
  height: number,
): string =>
  `fps=${quality.fps},scale=${width}:${height}:flags=lanczos,setsar=1`;

/** Encoder options for a quality; absent keeps the encoder defaults. */
export const encoderArgs = (
  quality: RenderQuality | null | undefined,
): string[] =>
  quality
    ? [
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        String(quality.crf),
        '-pix_fmt',
        'yuv420p',
      ]
    : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'];

const seconds = (ms: number): string => (ms / 1000).toFixed(3);

/** Re-encodes one stretch of the video (a cut). */
export const buildTrimArgs = (params: {
  inputPath: string;
  outputPath: string;
  range: ClipRange;
  quality?: RenderQuality | null;
}): string[] => [
  '-y',
  '-ss',
  seconds(params.range.startMs),
  '-i',
  params.inputPath,
  '-t',
  seconds(params.range.endMs - params.range.startMs),
  ...encoderArgs(params.quality),
  '-c:a',
  'aac',
  '-b:a',
  '128k',
  '-movflags',
  '+faststart',
  params.outputPath,
];

export interface ConcatSegment {
  readonly path: string;
  /** A still image held for `durationSeconds`. */
  readonly isImage: boolean;
  readonly hasAudio: boolean;
  readonly durationSeconds: number;
}

/** Still intros and outros hold this long. */
export const STILL_SEGMENT_SECONDS = 3;

export const isImagePath = (path: string): boolean =>
  /\.(png|jpe?g|webp)$/i.test(path);

/**
 * Intro, video and outro in one file: every part fitted to the output frame
 * and frame rate; parts without sound get silence so concat keeps both streams.
 */
export const buildConcatArgs = (params: {
  segments: readonly ConcatSegment[];
  width: number;
  height: number;
  fps: number;
  outputPath: string;
  quality?: RenderQuality | null;
}): string[] => {
  const { segments, width, height, fps } = params;
  const args: string[] = ['-y'];
  for (const segment of segments) {
    if (segment.isImage) {
      args.push(
        '-loop',
        '1',
        '-framerate',
        String(fps),
        '-t',
        String(segment.durationSeconds),
        '-i',
        segment.path,
      );
    } else {
      args.push('-i', segment.path);
    }
  }
  const silentIndex = new Map<number, number>();
  segments.forEach((segment, index) => {
    if (segment.hasAudio) return;
    silentIndex.set(index, segments.length + silentIndex.size);
    args.push(
      '-f',
      'lavfi',
      '-t',
      String(segment.durationSeconds),
      '-i',
      'anullsrc=r=44100:cl=stereo',
    );
  });
  const filters: string[] = [];
  const pairs: string[] = [];
  segments.forEach((_, index) => {
    filters.push(
      `[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p[cv${index}]`,
    );
    const audioIn = silentIndex.has(index)
      ? `[${silentIndex.get(index)}:a]`
      : `[${index}:a]`;
    filters.push(
      `${audioIn}aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[ca${index}]`,
    );
    pairs.push(`[cv${index}][ca${index}]`);
  });
  filters.push(`${pairs.join('')}concat=n=${segments.length}:v=1:a=1[cv][ca]`);
  return [
    ...args,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[cv]',
    '-map',
    '[ca]',
    ...encoderArgs(params.quality),
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    params.outputPath,
  ];
};

/** Splits a cover title in lines that fit the frame. */
/** The cover title in lines of `maxChars`, at most `maxLines`; a longer title ends in «…». */
export const wrapCoverTitle = (
  title: string,
  maxChars: number,
  maxLines = 4,
): string => {
  const lines: string[] = [];
  let line = '';
  for (const word of title.trim().split(/\s+/)) {
    if (line && line.length + word.length + 1 > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines.join('\n');
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s,;:.-]+$/, '')}…`;
  return kept.join('\n');
};

export const coverTitleFontSize = (height: number, width: number): number =>
  Math.round(Math.min(height, width * 1.4) / 11);

/**
 * The cover: a frame of the video or a library image, cropped to the frame,
 * with the title drawn from a file (no escaping of user text in the graph).
 */
/** Brand primary colour behind the cover title, or the neutral dark box. */
const coverBoxColor = (hex: string | null | undefined): string =>
  hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? `0x${hex.slice(1)}@0.85` : 'black@0.55';

export const buildCoverArgs = (params: {
  source:
    | { kind: 'frame'; videoPath: string; atSeconds: number }
    | { kind: 'image'; imagePath: string };
  width: number;
  height: number;
  outputPath: string;
  title?: { textFile: string; fontFile: string; boxColor?: string | null } | null;
}): string[] => {
  const { width, height } = params;
  const filters: string[] = [];
  if (params.source.kind === 'image') {
    filters.push(
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      'setsar=1',
    );
  }
  if (params.title) {
    const fontSize = coverTitleFontSize(height, width);
    filters.push(
      `drawtext=fontfile='${escapeFilterPath(params.title.fontFile)}'` +
        `:textfile='${escapeFilterPath(params.title.textFile)}'` +
        `:fontcolor=white:fontsize=${fontSize}:line_spacing=${Math.round(fontSize / 4)}` +
        `:box=1:boxcolor=${coverBoxColor(params.title.boxColor)}:boxborderw=${Math.round(fontSize / 2)}` +
        ':x=(w-text_w)/2:y=h*0.72-text_h/2',
    );
  }
  const input =
    params.source.kind === 'frame'
      ? [
          '-ss',
          params.source.atSeconds.toFixed(3),
          '-i',
          params.source.videoPath,
        ]
      : ['-i', params.source.imagePath];
  return [
    '-y',
    ...input,
    ...(filters.length > 0 ? ['-vf', filters.join(',')] : []),
    '-frames:v',
    '1',
    params.outputPath,
  ];
};
