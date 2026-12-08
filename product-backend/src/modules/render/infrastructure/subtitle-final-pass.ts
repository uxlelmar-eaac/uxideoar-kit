/**
 * The last pass of every render (PLAN-SUBTITULOS): the .ass made from the
 * resolved styles is burned over the video with its layers, so subtitles sit
 * above the avatar and the logo. Changing text, style or ranges repeats only
 * this pass over `video.base.mp4` (+ layers), never the scenes.
 */
import {
  access,
  copyFile,
  mkdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import {
  buildAss,
  createFontResolver,
  createTextMeasurer,
  cuesFromSrt,
  faceKey,
  facesUsed,
  FALLBACK_FONT_ID,
  findCatalogFont,
  parseFontMetrics,
  type FontMetrics,
  type ResolvedFace,
  type SubtitleCue,
  type TextMeasurer,
} from '../../../shared/subtitle-style';
import type { RenderQuality } from '../domain/render-finish';
import {
  subtitlesBurn,
  type RenderSubtitles,
} from '../domain/render-subtitles';
import { encoderArgs, escapeFilterPath } from './ffmpeg-finish';

/** Clean MP4 without subtitles or layers (artifact VIDEO_BASE). */
export const BASE_VIDEO_FILE = 'video.base.mp4';
/** Cues with the narration word timings, on the final timeline (after cut and intro). */
export const TIMED_CUES_FILE = 'subtitles.words.json';
export const SUBTITLE_ASS_FILE = 'subtitles.ass';
const JOB_FONTS_DIR = 'fonts';

export const subtitleCatalogDir = (): string =>
  process.env.SUBTITLE_FONTS_DIR ??
  join(process.cwd(), 'assets', 'subtitle-fonts');

export const subtitleUserFontsDir = (): string =>
  process.env.SUBTITLE_FONTS_STORAGE_DIR ??
  join(process.cwd(), 'storage', 'subtitle-fonts');

export const userFontPath = (ownerId: number, fileKey: string): string =>
  join(subtitleUserFontsDir(), String(ownerId), fileKey);

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

const faceFilePath = (
  face: ResolvedFace,
  subtitles: RenderSubtitles,
): string | null => {
  if (face.source === 'catalog') return join(subtitleCatalogDir(), face.file);
  const font = subtitles.userFonts.find(
    candidate => candidate.id === face.file,
  );
  return font ? userFontPath(font.ownerId, font.fileKey) : null;
};

/** Text widths from the font files the burn uses (boxes and pills fit the real text). */
export const loadTextMeasurer = async (
  subtitles: RenderSubtitles,
): Promise<TextMeasurer> => {
  const resolver = createFontResolver({
    userFonts: subtitles.userFonts,
    kitFontFamily: subtitles.kitFontFamily,
  });
  const metrics = new Map<string, FontMetrics>();
  for (const face of facesUsed(Object.values(subtitles.styles), resolver)) {
    const path = faceFilePath(face, subtitles);
    const bytes = path ? await readFile(path).catch(() => null) : null;
    const parsed = bytes ? parseFontMetrics(bytes) : null;
    if (parsed) metrics.set(faceKey(face), parsed);
  }
  return createTextMeasurer(face => metrics.get(faceKey(face)));
};

/** One folder per job with the faces its .ass names, plus DejaVu as the fallback. */
export const prepareFontsDir = async (
  jobDirectory: string,
  subtitles: RenderSubtitles,
): Promise<string> => {
  const dir = join(jobDirectory, JOB_FONTS_DIR);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const resolver = createFontResolver({
    userFonts: subtitles.userFonts,
    kitFontFamily: subtitles.kitFontFamily,
  });
  const faces = facesUsed(Object.values(subtitles.styles), resolver);
  const catalogFiles = new Set(
    findCatalogFont(FALLBACK_FONT_ID)!.faces.map(face => face.file),
  );
  for (const face of faces)
    if (face.source === 'catalog') catalogFiles.add(face.file);
  for (const file of catalogFiles) {
    const source = join(subtitleCatalogDir(), file);
    if (await exists(source))
      await copyFile(source, join(dir, file.replace('/', '__')));
  }
  for (const face of faces.filter(candidate => candidate.source === 'user')) {
    const font = subtitles.userFonts.find(
      candidate => candidate.id === face.file,
    );
    const source = font ? userFontPath(font.ownerId, font.fileKey) : null;
    // A deleted user font leaves libass on DejaVu Sans.
    if (source && (await exists(source)))
      await copyFile(source, join(dir, `user__${font!.fileKey}`));
  }
  return dir;
};

/** Cues of the delivered .srt, with the saved word timings where the cue text kept its words. */
export const cuesForPass = (
  srt: string,
  timed: readonly SubtitleCue[] | null,
): SubtitleCue[] =>
  cuesFromSrt(srt).map((cue, index) => {
    const saved = timed?.[index];
    const sameTimes =
      saved && saved.startMs === cue.startMs && saved.endMs === cue.endMs;
    return { ...cue, words: sameTimes ? (saved.words ?? null) : null };
  });

export const readTimedCues = async (
  jobDirectory: string,
): Promise<SubtitleCue[] | null> =>
  readFile(join(jobDirectory, TIMED_CUES_FILE), 'utf8')
    .then(text => JSON.parse(text) as SubtitleCue[])
    .catch(() => null);

export interface FinalPassInput {
  readonly jobDirectory: string;
  /** Video with its layers and without subtitles. */
  readonly inputPath: string;
  readonly outputPath: string;
  readonly subtitles: RenderSubtitles | null;
  readonly srt: string;
  readonly canvas: { readonly width: number; readonly height: number };
  readonly quality: RenderQuality | null;
  readonly emphasis?: Readonly<Record<number, readonly number[]>>;
}

export const buildFinalPassArgs = (params: {
  inputPath: string;
  outputPath: string;
  assPath: string;
  fontsDir: string;
  quality: RenderQuality | null;
}): string[] => [
  '-y',
  '-i',
  params.inputPath,
  '-vf',
  `subtitles=filename='${escapeFilterPath(params.assPath)}':fontsdir='${escapeFilterPath(params.fontsDir)}'`,
  '-map',
  '0:v',
  '-map',
  '0:a?',
  ...encoderArgs(params.quality),
  '-c:a',
  'copy',
  '-movflags',
  '+faststart',
  params.outputPath,
];

/**
 * Writes `subtitles.ass` and burns it over the input. Without anything to
 * burn the input is copied as is. Returns whether subtitles were burned.
 */
export const runSubtitleFinalPass = async (
  run: (command: string, args: readonly string[]) => Promise<unknown>,
  input: FinalPassInput,
): Promise<boolean> => {
  const subtitles = input.subtitles;
  const cues = cuesForPass(input.srt, await readTimedCues(input.jobDirectory));
  if (!subtitles || !subtitlesBurn(subtitles) || cues.length === 0) {
    if (input.inputPath !== input.outputPath)
      await copyFile(input.inputPath, input.outputPath);
    return false;
  }
  const ass = buildAss({
    canvas: input.canvas,
    cues,
    styles: subtitles.styles,
    mainStyleId: subtitles.mainStyleId,
    ranges: subtitles.ranges,
    emphasis: input.emphasis,
    resolveFont: createFontResolver({
      userFonts: subtitles.userFonts,
      kitFontFamily: subtitles.kitFontFamily,
    }),
    measure: await loadTextMeasurer(subtitles),
  });
  const assPath = join(input.jobDirectory, SUBTITLE_ASS_FILE);
  await writeFile(assPath, ass, 'utf8');
  const fontsDir = await prepareFontsDir(input.jobDirectory, subtitles);
  const target =
    input.inputPath === input.outputPath
      ? `${input.outputPath}.subs.mp4`
      : input.outputPath;
  await run(
    'ffmpeg',
    buildFinalPassArgs({
      inputPath: input.inputPath,
      outputPath: target,
      assPath,
      fontsDir,
      quality: input.quality,
    }),
  );
  if (target !== input.outputPath) {
    await copyFile(target, input.outputPath);
    await rm(target, { force: true });
  }
  return true;
};
