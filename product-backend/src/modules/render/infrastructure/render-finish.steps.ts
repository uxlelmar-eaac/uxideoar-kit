import { createHash } from 'node:crypto';
import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DEFAULT_FPS,
  type RenderBrand,
  type RenderQuality,
} from '../domain/render-finish';
import type {
  RenderArtifact,
  RenderCaptionWord,
  RenderJob,
} from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import {
  attachWords,
  cuesFromSrt,
  shiftCues,
} from '../../../shared/subtitle-style';
import { TIMED_CUES_FILE } from './subtitle-final-pass';
import {
  STILL_SEGMENT_SECONDS,
  buildConcatArgs,
  buildCoverArgs,
  coverTitleFontSize,
  isImagePath,
  shiftSrt,
  wrapCoverTitle,
  type ConcatSegment,
  type MediaProbe,
} from './ffmpeg-finish';
import type { BackgroundLookup } from './ffmpeg-render-engine';
import type { ClipPlan } from './ffmpeg-scene-motion';

/** The old fixed thumbnail point: inside the opening card. */
const DEFAULT_COVER_AT_MS = 500;

/**
 * Saves the cues of the delivered SRT with the narration word timings, on the
 * final timeline (cut, then intro), so the final subtitle pass can do
 * karaoke and word-by-word animation without re-running the scenes.
 */
export const writeTimedCues = async (params: {
  jobDirectory: string;
  srt: string;
  captions: readonly RenderCaptionWord[] | null;
  range: { startMs: number; endMs: number } | null;
  introMs: number;
}): Promise<void> => {
  const cues = shiftCues(
    shiftCues(
      attachWords(cuesFromSrt(params.srt), params.captions),
      params.range,
      0,
    ),
    null,
    params.introMs,
  );
  await writeFile(
    join(params.jobDirectory, TIMED_CUES_FILE),
    JSON.stringify(cues),
    'utf8',
  );
};

/** Cover: a library image or a frame (relative to the cut), with the title over it. */
export const coverArgs = async (params: {
  job: RenderJob;
  jobDirectory: string;
  videoPath: string;
  outputPath: string;
  size: { width: number; height: number };
  backgrounds: BackgroundLookup | undefined;
  fontFile: string;
}): Promise<string[]> => {
  const { job, size } = params;
  const cover = job.source.cover ?? null;
  const range = job.source.clipRange ?? null;
  const imagePath = cover?.assetId
    ? (params.backgrounds?.pathFor(cover.assetId) ?? null)
    : null;
  let title: {
    textFile: string;
    fontFile: string;
    boxColor: string | null;
  } | null = null;
  if (cover?.title) {
    const textFile = join(params.jobDirectory, 'cover-title.txt');
    const maxChars = Math.max(
      10,
      Math.floor(
        size.width / (coverTitleFontSize(size.height, size.width) * 0.6),
      ),
    );
    await writeFile(textFile, wrapCoverTitle(cover.title, maxChars), 'utf8');
    title = {
      textFile,
      fontFile: params.fontFile,
      boxColor: job.source.brand?.primaryColor ?? null,
    };
  }
  const atMs = Math.max(
    0,
    (cover?.atMs ?? DEFAULT_COVER_AT_MS) - (range?.startMs ?? 0),
  );
  return buildCoverArgs({
    source:
      imagePath !== null
        ? { kind: 'image', imagePath }
        : {
            kind: 'frame',
            videoPath: params.videoPath,
            atSeconds: range && cover?.atMs == null ? 0.5 : atMs / 1000,
          },
    width: size.width,
    height: size.height,
    outputPath: params.outputPath,
    title,
  });
};

/** An intro or outro asset as a concat segment; missing files are skipped. */
const brandSegment = async (
  assetId: number | null,
  backgrounds: BackgroundLookup | undefined,
  probeMedia: MediaProbe,
): Promise<ConcatSegment | null> => {
  const path = assetId ? (backgrounds?.pathFor(assetId) ?? null) : null;
  if (path === null) return null;
  if (isImagePath(path)) {
    return {
      path,
      isImage: true,
      hasAudio: false,
      durationSeconds: STILL_SEGMENT_SECONDS,
    };
  }
  const probe = await probeMedia(path);
  if (probe.durationSeconds <= 0) return null;
  return {
    path,
    isImage: false,
    hasAudio: probe.hasAudio,
    durationSeconds: probe.durationSeconds,
  };
};

/**
 * Puts the brand intro and outro around the video in place and returns the
 * subtitles moved by the intro length (and that length). Without either it changes nothing.
 */
export const wrapWithBrandSegments = async (params: {
  brand: RenderBrand | null;
  backgrounds: BackgroundLookup | undefined;
  probeMedia: MediaProbe;
  run: (command: string, args: readonly string[]) => Promise<unknown>;
  jobDirectory: string;
  videoPath: string;
  size: { width: number; height: number };
  quality: RenderQuality | null;
  srt: string;
}): Promise<{ srt: string; introMs: number }> => {
  const { brand, backgrounds, probeMedia } = params;
  const intro = await brandSegment(
    brand?.introAssetId ?? null,
    backgrounds,
    probeMedia,
  );
  const outro = await brandSegment(
    brand?.outroAssetId ?? null,
    backgrounds,
    probeMedia,
  );
  if (intro === null && outro === null) return { srt: params.srt, introMs: 0 };
  const main = await probeMedia(params.videoPath);
  const brandedPath = join(params.jobDirectory, 'video.branded.mp4');
  await params.run(
    'ffmpeg',
    buildConcatArgs({
      segments: [
        ...(intro ? [intro] : []),
        {
          path: params.videoPath,
          isImage: false,
          hasAudio: main.hasAudio,
          durationSeconds: main.durationSeconds,
        },
        ...(outro ? [outro] : []),
      ],
      width: params.size.width,
      height: params.size.height,
      fps: params.quality?.fps ?? DEFAULT_FPS,
      outputPath: brandedPath,
      quality: params.quality,
    }),
  );
  await rename(brandedPath, params.videoPath);
  const introMs = intro ? Math.round(intro.durationSeconds * 1000) : 0;
  return {
    srt: intro ? shiftSrt(params.srt, null, introMs) : params.srt,
    introMs,
  };
};

/** One produced file as an artifact: its path inside the job folder, size and checksum. */
export const describeArtifact = async (
  jobDirectory: string,
  filePath: string,
  kind: RenderArtifact['kind'],
): Promise<RenderArtifact> => {
  const [fileStat, content] = await Promise.all([
    stat(filePath),
    readFile(filePath),
  ]);
  return {
    kind,
    relativePath: filePath.slice(jobDirectory.length + 1),
    byteSize: fileStat.size,
    checksumSha256: createHash('sha256').update(content).digest('hex'),
  };
};

/** The scenes as the manifest lists them; AI shots say how many and how they covered the scene. */
export const manifestScenes = (
  scenes: readonly RenderScene[],
  sceneSeconds: readonly number[],
  clipPlans: readonly (ClipPlan | null)[],
) =>
  scenes.map((scene, index) => ({
    index,
    durationSeconds: sceneSeconds[index],
    text: scene.text,
    backgroundId: scene.backgroundId,
    ...(clipPlans[index]
      ? {
          clipFit: clipPlans[index].fit.kind,
          clipShots: clipPlans[index].shots.length,
        }
      : {}),
  }));
