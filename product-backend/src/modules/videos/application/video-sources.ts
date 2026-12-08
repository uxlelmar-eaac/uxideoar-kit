import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseCaptionWords } from '../../audio-tracks/domain/captions';
import type { RenderSceneInput } from '../../render/domain/render-storyboard';
import { renderScenesOf } from '../../render/domain/stored-scenes';
import {
  parseScriptBlocks,
  toNarration,
} from '../../scripts/domain/script-blocks';
import type { TimelineScene } from '../domain/video';
import {
  buildVideoTimeline,
  timelineDurationMs,
} from '../domain/video-timeline';

/** What a render of the video takes from its sources. */
export interface VideoRenderSources {
  scriptText: string;
  scenes: RenderSceneInput[] | undefined;
  narrationAssetId: number | null;
}

export interface VideoTimelineView {
  scenes: TimelineScene[];
  words: Array<{ text: string; startMs: number; endMs: number }>;
  durationMs: number;
  /** Whole mixed track (voice and background) to play under the preview. */
  audioUrl: string | null;
}

/** The links of a video that its sources come from; ownership is checked by the caller. */
interface VideoLinks {
  scriptId: string | null;
  projectId: string | null;
  audioTrackId: string | null;
  storyboardId: string | null;
}

const assetUrl = (assetId: number | null): string | null =>
  assetId === null ? null : `/backend/assets/${assetId}/content`;

/** Script text, scenes and project narration for a render or a preview. */
export const loadVideoSources = async (
  prisma: PrismaService,
  ownerId: number,
  video: VideoLinks,
): Promise<VideoRenderSources> => {
  let scriptText = '';
  if (video.scriptId) {
    const script = await prisma.script.findFirst({
      where: { id: video.scriptId, ownerId },
      select: { blocks: true },
    });
    scriptText = script ? toNarration(parseScriptBlocks(script.blocks)) : '';
  }
  let scenes: RenderSceneInput[] | undefined;
  let narrationAssetId: number | null = null;
  if (video.projectId) {
    const artifacts = await prisma.projectArtifact.findMany({
      where: {
        projectId: video.projectId,
        readyKey: {
          in: ['script.md', 'plan.md', 'scenes.json', 'narration.wav'],
        },
      },
      select: { readyKey: true, textContent: true, assetId: true },
    });
    const byKey = new Map(
      artifacts.map(artifact => [artifact.readyKey, artifact]),
    );
    if (!scriptText) {
      scriptText =
        byKey.get('script.md')?.textContent?.trim() ||
        byKey.get('plan.md')?.textContent?.trim() ||
        '';
    }
    scenes = renderScenesOf(byKey.get('scenes.json')?.textContent);
    narrationAssetId = byKey.get('narration.wav')?.assetId ?? null;
  }
  if (video.storyboardId) {
    const storyboard = await prisma.storyboard.findFirst({
      where: { id: video.storyboardId, ownerId },
      select: { scenes: true },
    });
    const picked = renderScenesOf(JSON.stringify(storyboard?.scenes ?? []));
    if (picked?.length) scenes = picked;
  }
  if (!scriptText && scenes?.length)
    scriptText = scenes.map(scene => scene.text ?? '').join('\n\n');
  return { scriptText, scenes, narrationAssetId };
};

/** The scenes on the video clock, the spoken words and the audio to preview with. */
export const loadVideoTimeline = async (
  prisma: PrismaService,
  ownerId: number,
  video: VideoLinks,
): Promise<VideoTimelineView> => {
  const { scriptText, scenes } = await loadVideoSources(prisma, ownerId, video);
  const track = video.audioTrackId
    ? await prisma.audioTrack.findFirst({
        where: { id: video.audioTrackId, ownerId },
        select: { captions: true, previewAssetId: true, voiceAssetId: true },
      })
    : null;
  const words = track ? parseCaptionWords(track.captions) : [];
  const narrationMs = words.length > 0 ? words[words.length - 1].endMs : null;
  const timeline = buildVideoTimeline({ scriptText, scenes, narrationMs });
  return {
    scenes: timeline,
    words,
    durationMs: timelineDurationMs(timeline),
    audioUrl: assetUrl(track?.previewAssetId ?? track?.voiceAssetId ?? null),
  };
};
