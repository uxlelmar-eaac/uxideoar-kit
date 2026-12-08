import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runProcessWithSpawn } from '../../render/infrastructure/process-runner';
import { frameRuns, type StopMotionPlan } from '../domain/stop-motion.plan';
import {
  buildConcatList,
  buildOverlayArgs,
  placementBox,
  type OverlayPlacement,
} from './avatar-overlay.ffmpeg';
import type { VideoProbe } from './stop-motion.audio';

export interface ComposeInput {
  readonly basePath: string;
  readonly outputPath: string;
  /** Folder that keeps the layer's own copy of its shots. */
  readonly shotsDir: string;
  readonly plan: StopMotionPlan;
  readonly probe: VideoProbe;
  readonly placement: OverlayPlacement;
  readonly scale: number;
  readonly jitter: boolean;
}

const fileOf = (slot: string): string => `${slot.replace(/[^\w-]/g, '_')}.png`;

/** Copies the shots a plan uses into the layer's folder. */
export const copyShots = async (
  plan: StopMotionPlan,
  sourceOf: (slot: string) => string,
  shotsDir: string,
): Promise<void> => {
  await mkdir(shotsDir, { recursive: true });
  for (const slot of new Set(plan.frames)) {
    await copyFile(sourceOf(slot), join(shotsDir, fileOf(slot)));
  }
};

/** Writes the concat list and runs the single overlay pass. */
export const composeOverlay = async (input: ComposeInput): Promise<void> => {
  const listPath = join(input.shotsDir, 'frames.ffconcat');
  await writeFile(
    listPath,
    buildConcatList(frameRuns(input.plan.frames), fileOf),
  );
  await runProcessWithSpawn(
    'ffmpeg',
    buildOverlayArgs({
      videoPath: input.basePath,
      listPath,
      outputPath: input.outputPath,
      box: placementBox(
        input.placement,
        input.scale,
        input.probe.width,
        input.probe.height,
      ),
      jitter: input.jitter,
      duration: input.probe.duration,
    }),
  );
};
