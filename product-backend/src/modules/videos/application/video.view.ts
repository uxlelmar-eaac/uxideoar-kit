import type {
  BrandKit,
  Prisma,
  RenderJobStatus,
  Video,
  VideoCut,
} from '@prisma/client';
import {
  parseCaptionStyle,
  parseCover,
  parseQuality,
  type CaptionStyle,
  type RenderCover,
  type RenderQuality,
} from '../../render/domain/render-finish';
import { parseAnimation, type SceneAnimation } from '../../render/domain/scene-animation';
import { parsePublish, type VideoPublish } from '../domain/video';

export const VIDEO_STATUSES = [
  'draft',
  'rendering',
  'ready',
  'failed',
] as const;
export type VideoStatus = (typeof VIDEO_STATUSES)[number];

/** The whole-video renders a summary needs (cuts are not the video). */
export const VIDEO_INCLUDE = {
  project: {
    select: { id: true, title: true, updatedAt: true, formatId: true },
  },
  script: { select: { id: true, title: true, updatedAt: true } },
  audioTrack: {
    select: {
      id: true,
      title: true,
      status: true,
      voiceAssetId: true,
      updatedAt: true,
    },
  },
  brandKit: { select: { id: true, name: true } },
  presenter: { select: { id: true, name: true } },
  avatar: { select: { id: true, name: true } },
  renders: {
    where: { cutId: null },
    orderBy: { createdAt: 'desc' },
    take: 12,
    select: {
      id: true,
      status: true,
      templateId: true,
      progress: true,
      stage: true,
      createdAt: true,
      artifacts: { select: { kind: true } },
    },
  },
  _count: { select: { cuts: true, renders: true } },
} satisfies Prisma.VideoInclude;

type VideoRow = Prisma.VideoGetPayload<{ include: typeof VIDEO_INCLUDE }>;
type RenderRow = VideoRow['renders'][number];

export interface VideoRenderSummary {
  id: string;
  status: RenderJobStatus;
  templateId: string;
  progress: number;
  stage: string;
  createdAt: string;
  hasThumbnail: boolean;
}

export interface VideoSummaryView {
  id: string;
  title: string;
  status: VideoStatus;
  formats: string[];
  project: { id: string; title: string } | null;
  script: { id: string; title: string } | null;
  audioTrack: { id: string; title: string; mixed: boolean } | null;
  brandKit: { id: string; name: string } | null;
  presenter: { id: string; name: string } | null;
  avatar: { id: string; name: string } | null;
  /** Newest successful render of the whole video, per format. */
  latestReady: VideoRenderSummary[];
  /** Renders still queued or running. */
  inProgress: VideoRenderSummary[];
  renderCount: number;
  cutCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoCutView {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  formatId: string;
  reason: string | null;
}

export interface VideoDetailView extends VideoSummaryView {
  lookId: string | null;
  visualStyleId: string | null;
  voiceId: string | null;
  quality: RenderQuality | null;
  captionStyle: CaptionStyle | null;
  cover: RenderCover | null;
  /** How the scene stills move when rendering; null keeps the classic push-in. */
  animation: SceneAnimation | null;
  publish: VideoPublish;
  cuts: VideoCutView[];
  /** A source changed after the newest successful render: render again to see it. */
  stale: { script: boolean; audio: boolean; scenes: boolean };
}

const toRenderSummary = (row: RenderRow): VideoRenderSummary => ({
  id: row.id,
  status: row.status,
  templateId: row.templateId,
  progress: row.progress,
  stage: row.stage,
  createdAt: row.createdAt.toISOString(),
  hasThumbnail: row.artifacts.some(artifact => artifact.kind === 'THUMBNAIL'),
});

const isOpen = (status: RenderJobStatus) =>
  status === 'QUEUED' || status === 'RUNNING';

export function videoStatusOf(
  renders: readonly { status: RenderJobStatus }[],
): VideoStatus {
  if (renders.some(render => isOpen(render.status))) return 'rendering';
  const latest = renders[0];
  if (!latest) return 'draft';
  if (renders.some(render => render.status === 'SUCCEEDED')) {
    return latest.status === 'FAILED' ? 'failed' : 'ready';
  }
  return latest.status === 'CANCELLED' ? 'draft' : 'failed';
}

export function toSummaryView(row: VideoRow): VideoSummaryView {
  const renders = row.renders.map(toRenderSummary);
  const seen = new Set<string>();
  const latestReady = renders.filter(render => {
    if (render.status !== 'SUCCEEDED' || seen.has(render.templateId))
      return false;
    seen.add(render.templateId);
    return true;
  });
  return {
    id: row.id,
    title: row.title,
    status: videoStatusOf(row.renders),
    formats: row.formats,
    project: row.project
      ? { id: row.project.id, title: row.project.title }
      : null,
    script: row.script ? { id: row.script.id, title: row.script.title } : null,
    audioTrack: row.audioTrack
      ? {
          id: row.audioTrack.id,
          title: row.audioTrack.title,
          mixed: row.audioTrack.voiceAssetId !== null,
        }
      : null,
    brandKit: row.brandKit
      ? { id: row.brandKit.id, name: row.brandKit.name }
      : null,
    presenter: row.presenter
      ? { id: row.presenter.id, name: row.presenter.name }
      : null,
    avatar: row.avatar ? { id: row.avatar.id, name: row.avatar.name } : null,
    latestReady,
    inProgress: renders.filter(render => isOpen(render.status)),
    renderCount: row._count.renders,
    cutCount: row._count.cuts,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const toCutView = (cut: VideoCut): VideoCutView => ({
  id: cut.id,
  title: cut.title,
  startMs: cut.startMs,
  endMs: cut.endMs,
  formatId: cut.formatId,
  reason: cut.reason,
});

export function toDetailView(
  row: VideoRow & { cuts: VideoCut[] },
  scenesUpdatedAt: Date | null,
): VideoDetailView {
  const lastReady =
    row.renders.find(render => render.status === 'SUCCEEDED')?.createdAt ??
    null;
  const after = (date: Date | null | undefined) =>
    Boolean(lastReady && date && date > lastReady);
  return {
    ...toSummaryView(row),
    lookId: row.lookId,
    visualStyleId: row.visualStyleId,
    voiceId: row.voiceId,
    quality: parseQuality(row.quality),
    captionStyle: parseCaptionStyle(row.captionStyle),
    cover: parseCover(row.cover),
    animation: parseAnimation(row.animation),
    publish: parsePublish(row.publish),
    cuts: row.cuts.map(toCutView),
    stale: {
      script: after(row.script?.updatedAt),
      audio: after(row.audioTrack?.updatedAt),
      scenes: after(scenesUpdatedAt),
    },
  };
}

export interface BrandKitView {
  id: string;
  name: string;
  logoAssetId: number | null;
  logoPosition: string;
  logoOpacity: number;
  logoScale: number;
  introAssetId: number | null;
  outroAssetId: number | null;
  primaryColor: string | null;
  accentColor: string | null;
  fontFamily: string | null;
  defaultVoiceId: string | null;
  /** Applied on its own to studio renders and covers. */
  isDefault: boolean;
  videoCount: number;
  updatedAt: string;
}

export const toBrandKitView = (
  row: BrandKit & { _count: { videos: number } },
): BrandKitView => ({
  id: row.id,
  name: row.name,
  logoAssetId: row.logoAssetId,
  logoPosition: row.logoPosition,
  logoOpacity: row.logoOpacity,
  logoScale: row.logoScale,
  introAssetId: row.introAssetId,
  outroAssetId: row.outroAssetId,
  primaryColor: row.primaryColor,
  accentColor: row.accentColor,
  fontFamily: row.fontFamily,
  defaultVoiceId: row.defaultVoiceId,
  isDefault: row.isDefault,
  videoCount: row._count.videos,
  updatedAt: row.updatedAt.toISOString(),
});

export type { Video };
