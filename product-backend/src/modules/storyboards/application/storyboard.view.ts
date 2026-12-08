import type { Prisma } from '@prisma/client';
import { parseCaptionWords } from '../../audio-tracks/domain/captions';
import {
  filledScenes,
  parseStoryboardScenes,
  type StoryboardScene,
} from '../domain/storyboard';

export const STORYBOARD_INCLUDE = {
  script: { select: { id: true, title: true } },
  audioTrack: {
    select: {
      id: true,
      title: true,
      captions: true,
      previewAssetId: true,
      voiceAssetId: true,
    },
  },
  _count: { select: { projects: true } },
} satisfies Prisma.StoryboardInclude;

type StoryboardRow = Prisma.StoryboardGetPayload<{
  include: typeof STORYBOARD_INCLUDE;
}>;
type StoryboardDetailRow = Prisma.StoryboardGetPayload<{
  include: typeof STORYBOARD_INCLUDE & {
    projects: { select: { id: true; title: true } };
  };
}>;

export interface StoryboardSummaryView {
  id: string;
  title: string;
  formatId: string;
  visualStyleId: string | null;
  lookId: string | null;
  sceneCount: number;
  illustratedCount: number;
  /** First scene image, for the list thumbnail. */
  coverUrl: string | null;
  script: { id: string; title: string } | null;
  audioTrack: { id: string; title: string } | null;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoryboardDetailView extends StoryboardSummaryView {
  scenes: StoryboardScene[];
  /** The narration that times the preview: the track mix and its spoken length. */
  narration: { url: string; durationMs: number | null } | null;
  projects: Array<{ id: string; title: string }>;
}

export const assetUrl = (assetId: number): string =>
  `/backend/assets/${assetId}/content`;

export function toSummaryView(row: StoryboardRow): StoryboardSummaryView {
  const scenes = filledScenes(parseStoryboardScenes(row.scenes));
  const cover =
    scenes.find(scene => scene.backgroundId !== null)?.backgroundId ?? null;
  return {
    id: row.id,
    title: row.title,
    formatId: row.formatId,
    visualStyleId: row.visualStyleId,
    lookId: row.lookId,
    sceneCount: scenes.length,
    illustratedCount: scenes.filter(scene => scene.backgroundId !== null)
      .length,
    coverUrl: cover === null ? null : assetUrl(cover),
    script: row.script,
    audioTrack: row.audioTrack
      ? { id: row.audioTrack.id, title: row.audioTrack.title }
      : null,
    projectCount: row._count.projects,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toDetailView(row: StoryboardDetailRow): StoryboardDetailView {
  const track = row.audioTrack;
  const audioAssetId = track?.previewAssetId ?? track?.voiceAssetId ?? null;
  const words = track ? parseCaptionWords(track.captions) : [];
  return {
    ...toSummaryView(row),
    scenes: parseStoryboardScenes(row.scenes),
    narration:
      audioAssetId === null
        ? null
        : {
            url: assetUrl(audioAssetId),
            durationMs: words.length > 0 ? words[words.length - 1].endMs : null,
          },
    projects: row.projects,
  };
}
