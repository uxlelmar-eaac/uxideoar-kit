import { Logger } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import {
  SidecarJobClient,
  type SidecarEndpoint,
  type SidecarHealth,
} from '../../../../common/infrastructure/sidecar/sidecar-job.client';
import { mapWithConcurrency } from '../../../studio/application/studio-scene-images';
import { KINDS_WITH_LIP_SYNC } from '../../domain/scene-kind';
import type {
  SceneClipBatchContext,
  SceneClipEngine,
  SceneClipEngineId,
  SceneClipResult,
  SceneClipTarget,
} from '../../domain/scene-clip-engine';
import { NO_SOURCE_ASSET_ID, hashOf, type SidecarClipStore } from './sidecar-clip.store';

const HEALTH_CACHE_MS = 30_000;
const logger = new Logger('SceneClipEngines');

export interface SidecarEngineSettings {
  readonly id: SceneClipEngineId;
  /** Read on every check, so a deployment can switch a sidecar on without a restart. */
  readonly endpoint: () => SidecarEndpoint | null;
  /** Sidecar task for a target; null when this engine does not draw it. */
  readonly taskFor: (target: SceneClipTarget) => string | null;
  readonly concurrency: number;
  readonly maxWaitMs: number;
  /** Component of the licence manifest that draws the clip, kept as the clip's model. */
  readonly model: string;
  readonly isDesigned: boolean;
  /** True when the sidecar needs the scene still as a picture to start from. */
  readonly sendsStill: boolean;
  /** Extra fields of the payload, on top of the common ones. */
  readonly extraPayload?: (target: SceneClipTarget, context: SceneClipBatchContext) => Record<string, unknown>;
}

/**
 * One engine backed by a render sidecar. It checks the sidecar health (and
 * the tasks it offers), keys each clip on everything that changes the
 * picture, and stores the result in the library. A scene it cannot draw is
 * left out of the result, so the next engine of the chain takes it.
 */
export class SidecarSceneEngine implements SceneClipEngine {
  readonly id: SceneClipEngineId;
  private healthCache: { at: number; health: SidecarHealth } | null = null;

  constructor(
    private readonly settings: SidecarEngineSettings,
    private readonly store: SidecarClipStore,
    private readonly client: SidecarJobClient = new SidecarJobClient(),
    private readonly now: () => number = Date.now,
  ) {
    this.id = settings.id;
  }

  async isAvailable(): Promise<boolean> {
    return (await this.health()).ok;
  }

  canRender(target: SceneClipTarget): boolean {
    const task = this.settings.taskFor(target);
    if (task === null) return false;
    const tasks = this.healthCache?.health.tasks ?? [];
    return tasks.length === 0 || tasks.includes(task);
  }

  async renderBatch(
    targets: readonly SceneClipTarget[],
    context: SceneClipBatchContext,
  ): Promise<ReadonlyMap<number, SceneClipResult>> {
    const results = new Map<number, SceneClipResult>();
    const endpoint = this.settings.endpoint();
    if (endpoint === null) return results;
    await mapWithConcurrency([...targets], this.settings.concurrency, async (target) => {
      const result = await this.renderOne(endpoint, target, context);
      if (result) results.set(target.index, result);
      await context.onTargetDone();
    });
    return results;
  }

  private async renderOne(
    endpoint: SidecarEndpoint,
    target: SceneClipTarget,
    context: SceneClipBatchContext,
  ): Promise<SceneClipResult | null> {
    const task = this.settings.taskFor(target);
    if (task === null) return null;
    const lipSync = KINDS_WITH_LIP_SYNC.has(target.kind) && target.narration !== null;
    const audio = lipSync ? await readFile(target.narration!.wavPath) : null;
    const picture = {
      task,
      kind: target.kind,
      spec: target.spec,
      text: target.scene.text,
      imagePrompt: target.scene.imagePrompt ?? null,
      action: target.scene.action ?? null,
      width: context.frame.width,
      height: context.frame.height,
      visualStyleId: context.visualStyleId,
      intensity: context.intensity,
      still: this.settings.sendsStill ? target.stillAssetId : null,
      audio: audio === null ? null : hashOf(audio.toString('base64')),
      seconds: lipSync ? Number(target.seconds.toFixed(2)) : null,
    };
    const key = {
      sourceAssetId: target.stillAssetId ?? NO_SOURCE_ASSET_ID,
      providerId: this.id,
      promptHash: hashOf(picture),
      aspect: context.orientation,
    };
    const ready = (clips: SceneClipResult['clips']): SceneClipResult => ({
      clips,
      isDesigned: this.settings.isDesigned,
      framesPerSecond: 30,
    });
    const cached = await this.store.cached(context.ownerId, key, target.seconds, lipSync);
    if (cached) return ready([cached]);
    const start = await this.store.begin(context.ownerId, key, this.settings.model, this.settings.maxWaitMs);
    if (start === null) return null;
    const { rowId } = start;
    if (start.resumeJobId !== null) {
      const resumed = await this.resume(endpoint, rowId, start.resumeJobId, target, context);
      if (resumed) return ready([resumed]);
    }
    try {
      const still =
        this.settings.sendsStill && target.stillAssetId !== null
          ? await this.store.stillOf(context.ownerId, target.stillAssetId)
          : null;
      const payload: Record<string, unknown> = {
        ...picture,
        sceneIndex: target.index,
        sceneCount: context.sceneCount,
        seconds: target.seconds,
        framesPerSecond: 30,
        image: still,
        audio: audio === null ? null : { data: audio.toString('base64'), mimeType: 'audio/wav', seconds: target.narration!.seconds },
        ...(this.settings.extraPayload?.(target, context) ?? {}),
      };
      const jobId = await this.client.submit(endpoint, task, payload, context.signal);
      await this.store.remember(rowId, jobId);
      const clip = await this.client.await(endpoint, jobId, this.settings.maxWaitMs, context.signal);
      return ready([await this.saveClip(rowId, clip, target, context)]);
    } catch (error) {
      if (context.signal?.aborted) throw error;
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`${this.id} could not draw scene ${target.index + 1} of ${context.jobId}: ${message}`);
      await this.store.fail(rowId, message);
      return null;
    }
  }

  /** Polls a job left running by an interrupted render or prefetch; null when the sidecar lost it. */
  private async resume(
    endpoint: SidecarEndpoint,
    rowId: string,
    jobId: string,
    target: SceneClipTarget,
    context: SceneClipBatchContext,
  ): Promise<SceneClipResult['clips'][number] | null> {
    try {
      const clip = await this.client.await(endpoint, jobId, this.settings.maxWaitMs, context.signal);
      return await this.saveClip(rowId, clip, target, context);
    } catch (error) {
      if (context.signal?.aborted) throw error;
      return null;
    }
  }

  private saveClip(
    rowId: string,
    clip: { bytes: Buffer; seconds: number | null },
    target: SceneClipTarget,
    context: SceneClipBatchContext,
  ): Promise<SceneClipResult['clips'][number]> {
    return this.store.save(
      rowId,
      context.ownerId,
      clip.bytes,
      `escena-animada-${target.kind}-${target.index + 1}.mp4`,
      target.scene.text,
      clip.seconds ?? target.seconds,
    );
  }

  private async health(): Promise<SidecarHealth> {
    if (this.healthCache && this.now() - this.healthCache.at < HEALTH_CACHE_MS) return this.healthCache.health;
    const endpoint = this.settings.endpoint();
    const health = endpoint === null ? { ok: false, tasks: [] } : await this.client.health(endpoint);
    this.healthCache = { at: this.now(), health };
    return health;
  }
}
