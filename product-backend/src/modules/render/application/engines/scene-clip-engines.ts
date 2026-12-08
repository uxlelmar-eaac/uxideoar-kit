import { sidecarEndpointFromEnv, type SidecarJobClient } from '../../../../common/infrastructure/sidecar/sidecar-job.client';
import { videoAspectFor, videoModelFor } from '../../../ai/domain/video-generation';
import { sceneMotionPrompt } from '../../domain/scene-animation';
import type { SceneClipEngine, SceneClipTarget } from '../../domain/scene-clip-engine';
import type { AiVideoSpec, AvatarSpec, SceneKind } from '../../domain/scene-kind';
import {
  visualStyleOrNull,
  type VisualStyleId,
} from '../../domain/visual-style';
import type { SidecarClipStore } from './sidecar-clip.store';
import { SidecarSceneEngine } from './sidecar-scene.engine';

const MINUTE_MS = 60_000;

const positiveIntFromEnv = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

/** Canvas templates of `uxideoar-motion`, one per kind it draws. */
const MOTION_TASKS: Partial<Record<SceneKind, string>> = {
  'motion-graphics': 'motion-graphics',
  whiteboard: 'whiteboard',
  cartoon: 'cartoon',
  diagram: 'diagram',
  avatar: 'avatar-2d',
};

export const createMotionEngine = (store: SidecarClipStore, client?: SidecarJobClient): SceneClipEngine =>
  new SidecarSceneEngine(
    {
      id: 'motion',
      endpoint: () => sidecarEndpointFromEnv('MOTION_RENDERER_URL', 'MOTION_RENDERER_TOKEN'),
      taskFor: (target) => MOTION_TASKS[target.kind] ?? null,
      concurrency: positiveIntFromEnv('MOTION_RENDER_CONCURRENCY', 2),
      maxWaitMs: 10 * MINUTE_MS,
      model: 'napi-rs-canvas',
      isDesigned: true,
      sendsStill: true,
    },
    store,
    client,
  );

export const createManimEngine = (store: SidecarClipStore, client?: SidecarJobClient): SceneClipEngine =>
  new SidecarSceneEngine(
    {
      id: 'manim',
      endpoint: () => sidecarEndpointFromEnv('MANIM_RENDERER_URL', 'MANIM_RENDERER_TOKEN'),
      taskFor: (target) => (target.kind === 'diagram' ? 'diagram' : null),
      concurrency: positiveIntFromEnv('MANIM_RENDER_CONCURRENCY', 2),
      maxWaitMs: 10 * MINUTE_MS,
      model: 'manim-community',
      isDesigned: true,
      sendsStill: false,
    },
    store,
    client,
  );

/** What the open video model is asked: the spec's prompt, else the motion prompt of the still. */
export const aiVideoPrompt = (
  target: SceneClipTarget,
  intensity: Parameters<typeof sceneMotionPrompt>[1],
  visualStyleId: VisualStyleId | null = null,
): string => {
  const spec = target.spec as AiVideoSpec;
  const subject = spec.prompt ?? target.scene.imagePrompt ?? target.scene.text;
  const motionStyle = visualStyleOrNull(visualStyleId)?.clipMotionStyle ?? null;
  const base = sceneMotionPrompt(
    { ...target.scene, imagePrompt: subject },
    intensity,
    { motionStyle },
  );
  return `${base} Visual style: ${aiVideoStyleOf(spec, visualStyleId)}.`;
};

/** `cinematic` is the spec default: a visual style with its own clip style replaces it; any other pick stays. */
export const aiVideoStyleOf = (
  spec: AiVideoSpec,
  visualStyleId: VisualStyleId | null,
): string => {
  const picked = spec.style ?? 'cinematic';
  if (picked !== 'cinematic') return picked;
  return visualStyleOrNull(visualStyleId)?.aiVideoStyle ?? picked;
};

export const createGpuVideoEngine = (store: SidecarClipStore, client?: SidecarJobClient): SceneClipEngine =>
  new SidecarSceneEngine(
    {
      id: 'gpu-video',
      endpoint: () => sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN'),
      taskFor: (target) =>
        target.kind !== 'ai-video' ? null : target.stillAssetId === null ? 'text-to-video' : 'image-to-video',
      concurrency: positiveIntFromEnv('GPU_RENDER_CONCURRENCY', 1),
      maxWaitMs: 20 * MINUTE_MS,
      model: videoModelFor('open-gpu'),
      isDesigned: false,
      sendsStill: true,
      extraPayload: (target, context) => ({
        model: videoModelFor('open-gpu'),
        prompt: aiVideoPrompt(target, context.intensity, context.visualStyleId),
        style: aiVideoStyleOf(
          target.spec as AiVideoSpec,
          context.visualStyleId,
        ),
        aspectRatio: videoAspectFor(context.orientation),
      }),
    },
    store,
    client,
  );

/**
 * The GPU talking head needs a portrait and the scene narration; the
 * stylized presenter (or a scene without voice) goes to the 2D rig of the
 * motion sidecar instead.
 */
export const createGpuAvatarEngine = (store: SidecarClipStore, client?: SidecarJobClient): SceneClipEngine =>
  new SidecarSceneEngine(
    {
      id: 'gpu-avatar',
      endpoint: () => sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN'),
      taskFor: (target) => {
        const spec = target.spec as AvatarSpec;
        const portrait = spec.portraitAssetId ?? target.stillAssetId;
        return target.kind === 'avatar' && spec.presenter === 'portrait' && portrait !== null && target.narration !== null
          ? 'avatar'
          : null;
      },
      concurrency: 1,
      maxWaitMs: 30 * MINUTE_MS,
      model: process.env.GPU_AVATAR_MODEL?.trim() || 'infinitetalk',
      isDesigned: false,
      sendsStill: true,
      extraPayload: () => ({ model: process.env.GPU_AVATAR_MODEL?.trim() || 'infinitetalk' }),
    },
    store,
    client,
  );
