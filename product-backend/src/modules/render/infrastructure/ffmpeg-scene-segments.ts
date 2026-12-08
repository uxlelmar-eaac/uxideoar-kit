import { isAnimated } from '../domain/scene-animation';
import {
  buildSceneFilterArgs,
  createSceneGraphSink,
  finishSceneArgs,
  prepareSceneGraph,
  type SceneFilterParams,
  type SceneGraph,
} from './ffmpeg-scene-filters';
import { FRAMES_PER_SECOND } from './ffmpeg-scene-motion';
import { cachedSegment } from './scene-segment-cache';

/** Near-lossless and fast: the join re-encodes every segment once more. */
const SEGMENT_ENCODER_ARGS = [
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '14',
  '-pix_fmt',
  'yuv420p',
];
const SEGMENT_LABEL = 'segment';

/**
 * Animated scenes (eased moves at twice the frame, clip interpolation) are what
 * make one montage command slow and hungry; plain stills stay one command.
 */
export const shouldRenderInSegments = (params: SceneFilterParams): boolean =>
  isAnimated(params.animation) ||
  (params.clipPlans ?? []).some(plan => plan !== null);

/** One scene alone, video only, already padded for the crossfade into it. */
export const buildSceneSegmentArgs = (
  graph: SceneGraph,
  index: number,
  outputPath: string,
): string[] => {
  const sink = createSceneGraphSink();
  graph.buildScene(index, sink, SEGMENT_LABEL);
  sink.args.push(
    '-filter_complex',
    sink.filters.join(';'),
    '-map',
    `[${SEGMENT_LABEL}]`,
    '-an',
    '-r',
    String(FRAMES_PER_SECOND),
    '-t',
    String(graph.sceneSeconds[index]),
    ...SEGMENT_ENCODER_ARGS,
    outputPath,
  );
  return sink.args;
};

/** The finished segments crossed with the scene transitions, then logo, audio and encode as always. */
export const buildSegmentJoinArgs = (
  graph: SceneGraph,
  params: SceneFilterParams,
  segmentPaths: readonly string[],
): string[] => {
  const sink = createSceneGraphSink();
  segmentPaths.forEach((path, index) => {
    const input = sink.addInput('-i', path);
    // xfade needs one time base on both sides.
    sink.filters.push(`[${input}:v]settb=AVTB,setsar=1[v${index}]`);
  });
  return finishSceneArgs(sink, graph, params);
};

export interface SceneMontageOptions {
  /** Workspace folder where finished scene segments wait for the next render. */
  readonly cacheDirectory: string;
  readonly run: (command: string, args: readonly string[]) => Promise<void>;
  readonly onSceneDone?: (done: number, total: number) => Promise<void>;
}

/**
 * The ffmpeg arguments that write the base video. A heavy render first encodes
 * each scene on its own (one at a time, cached by content), so a failure keeps
 * the scenes already done and a retry starts at the first missing one.
 */
export const sceneMontageArgs = async (
  params: SceneFilterParams,
  options: SceneMontageOptions,
): Promise<string[]> => {
  if (!shouldRenderInSegments(params)) return buildSceneFilterArgs(params);
  const graph = prepareSceneGraph(params);
  const total = graph.scenes.length;
  const segmentPaths: string[] = [];
  for (let index = 0; index < total; index += 1) {
    const segment = await cachedSegment(
      options.cacheDirectory,
      outputPath => buildSceneSegmentArgs(graph, index, outputPath),
      args => options.run('ffmpeg', args),
    );
    segmentPaths.push(segment.path);
    await options.onSceneDone?.(index + 1, total);
  }
  return buildSegmentJoinArgs(graph, params, segmentPaths);
};
