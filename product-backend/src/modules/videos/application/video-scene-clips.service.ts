import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { VideoGenerationService } from '../../ai/application/video-generation.service';
import type { VideoProviderId } from '../../ai/domain/video-generation';
import { RenderJobService } from '../../render/application/render-job.service';
import { SceneAnimator } from '../../render/application/scene-animator';
import { SceneClipPrefetch } from '../../render/application/scene-clip-prefetch';
import { maxAiClips } from '../../render/domain/scene-animation';
import type { SceneClipEngineId } from '../../render/domain/scene-clip-engine';
import { VideoRenderService } from './video-render.service';
import { VideosService } from './videos.service';

export const SCENE_CLIP_STATUSES = ['none', 'pending', 'ready', 'failed'] as const;
export type SceneClipStatus = (typeof SCENE_CLIP_STATUSES)[number];

export interface SceneClipView {
  /** Scene position among the video's scenes, from 0. */
  index: number;
  /** The scene still; clips are looked up by it. */
  backgroundId: number | null;
  status: SceneClipStatus;
  clipAssetId: number | null;
  clipUrl: string | null;
  providerId: string | null;
  error: string | null;
  /** How the scene is drawn (`motion-graphics`, `cartoon`...); null is a still that moves. */
  kind: string | null;
}

export interface VideoSceneClipsView {
  /** Clip providers the owner has connected, in preference order. */
  providers: VideoProviderId[];
  /** AI clips a render makes at most; the rest of the scenes move locally. */
  maxClips: number;
  /** Scenes whose background is a still, so AI can animate them. */
  stillCount: number;
  clips: SceneClipView[];
  /** Engines that can draw scenes right now (sidecars up, keys connected). */
  engines: Record<SceneClipEngineId, boolean>;
  /** True while the scene clips are being drawn ahead of the render. */
  prefetching: boolean;
}

export interface SceneClipPrefetchView {
  /** Formats whose clips started drawing now; the rest were already running. */
  started: string[];
}

const knownStatus = (value: string): SceneClipStatus =>
  (SCENE_CLIP_STATUSES as readonly string[]).includes(value) ? (value as SceneClipStatus) : 'none';

/** What the montage shows per scene: its newest AI clip, if any, and what can still be animated. */
@Injectable()
export class VideoSceneClipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideosService,
    private readonly generation: VideoGenerationService,
    private readonly rendering: VideoRenderService,
    private readonly renders: RenderJobService,
    private readonly animator: SceneAnimator,
    private readonly prefetcher: SceneClipPrefetch,
  ) {}

  /** Draws the scene clips of every format now, so the render only composes. */
  async prefetch(ownerId: number, videoId: string): Promise<SceneClipPrefetchView> {
    const video = await this.videos.requireOwned(ownerId, videoId);
    const base = await this.rendering.command(ownerId, videoId);
    const started: string[] = [];
    for (const templateId of video.formats) {
      const job = await this.renders.draft({ ...base, templateId }, { id: ownerId, role: 'CLIENT' });
      const draft = { ...job, id: `prefetch-${job.id}` };
      if (this.prefetcher.start(`${videoId}:${templateId}`, draft)) started.push(templateId);
    }
    return { started };
  }

  /** Kinds a rich render will give scenes that have none (the style card's planner); empty otherwise. */
  private async plannedKinds(ownerId: number, videoId: string): Promise<(string | undefined)[]> {
    try {
      const base = await this.rendering.command(ownerId, videoId);
      if (base.finish?.animation?.mode !== 'rich') return [];
      const job = await this.renders.draft(base, { id: ownerId, role: 'CLIENT' });
      return (job.scenes ?? []).map((scene) => scene.kind);
    } catch {
      return [];
    }
  }

  async list(ownerId: number, videoId: string): Promise<VideoSceneClipsView> {
    const { scenes } = await this.videos.sources(ownerId, videoId);
    const list = scenes ?? [];
    const ids = [
      ...new Set(list.flatMap((scene) => (typeof scene.backgroundId === 'number' ? [scene.backgroundId] : []))),
    ];
    const stills = new Set(
      (
        await this.prisma.userAsset.findMany({
          where: { userId: ownerId, id: { in: ids }, kind: 'IMAGE' },
          select: { id: true },
        })
      ).map((row) => row.id),
    );
    const rows = await this.prisma.sceneClip.findMany({
      where: { ownerId, sourceAssetId: { in: [...stills] } },
      orderBy: { updatedAt: 'desc' },
    });
    const newest = new Map<number, (typeof rows)[number]>();
    for (const row of rows) {
      const current = newest.get(row.sourceAssetId);
      // A ready clip wins over a newer failure: the montage still has something to play.
      if (!current || (current.status !== 'ready' && row.status === 'ready')) newest.set(row.sourceAssetId, row);
    }
    const planned = await this.plannedKinds(ownerId, videoId);
    const clips = list.map((scene, index): SceneClipView => {
      const backgroundId = typeof scene.backgroundId === 'number' ? scene.backgroundId : null;
      const row = backgroundId === null ? undefined : newest.get(backgroundId);
      const ready = row?.status === 'ready' && row.clipAssetId !== null;
      return {
        index,
        backgroundId,
        status: row ? knownStatus(row.status) : 'none',
        clipAssetId: ready ? row.clipAssetId : null,
        clipUrl: ready ? `/backend/assets/${row.clipAssetId}/content` : null,
        providerId: row?.providerId ?? null,
        error: row?.status === 'failed' ? row.error : null,
        kind: scene.kind ?? planned[index] ?? null,
      };
    });
    return {
      providers: await this.generation.providers(ownerId),
      maxClips: maxAiClips(),
      stillCount: list.filter((scene) => typeof scene.backgroundId === 'number' && stills.has(scene.backgroundId))
        .length,
      clips,
      engines: await this.animator.engineStatus(ownerId),
      prefetching: this.prefetcher.isRunning(`${videoId}:`),
    };
  }
}
