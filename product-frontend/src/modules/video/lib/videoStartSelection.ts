import { putVideoSubtitles } from '@/modules/subtitles/api/subtitles.api';
import { createVideo, updateVideo, type VideoDetail, type VideoPatch } from '../api/videos.api';

/** Empty select value: "nothing picked", so the server keeps its own default. */
export const NOTHING_PICKED = '';

/**
 * What a new video takes from the independent studio tools. Every field is a pick of
 * something already made; only the script (or a project that brings one) is required.
 */
export interface VideoStartSelection {
  title: string;
  scriptId: string;
  /** Project whose scenes the video uses; it also brings its script and audio if none is picked. */
  scenesProjectId: string;
  /** Scenes made in the Escenas section (a storyboard); they win over the project's scenes. */
  storyboardId: string;
  audioTrackId: string;
  /** Automatic narration voice, used only when no audio track is picked. */
  voiceId: string;
  brandKitId: string;
  /** Presenter whose voice and portrait the render uses. */
  presenterId: string;
  /** Avatar laid over each finished render. */
  avatarId: string;
  subtitleStyleId: string;
  lookId: string;
}

export const EMPTY_VIDEO_START_SELECTION: VideoStartSelection = {
  title: '',
  scriptId: NOTHING_PICKED,
  scenesProjectId: NOTHING_PICKED,
  storyboardId: NOTHING_PICKED,
  audioTrackId: NOTHING_PICKED,
  voiceId: NOTHING_PICKED,
  brandKitId: NOTHING_PICKED,
  presenterId: NOTHING_PICKED,
  avatarId: NOTHING_PICKED,
  subtitleStyleId: NOTHING_PICKED,
  lookId: NOTHING_PICKED,
};

export const hasVideoScriptSource = (selection: VideoStartSelection): boolean =>
  selection.scriptId !== NOTHING_PICKED || selection.scenesProjectId !== NOTHING_PICKED;

const picked = (value: string): string | undefined =>
  value === NOTHING_PICKED ? undefined : value;

export function buildCreateVideoInput(
  selection: VideoStartSelection,
): Parameters<typeof createVideo>[0] {
  return {
    title: picked(selection.title.trim()),
    projectId: picked(selection.scenesProjectId),
    scriptId: picked(selection.scriptId),
    audioTrackId: picked(selection.audioTrackId),
  };
}

/** Picks the create call does not take; empty when nothing else was chosen. */
export function buildVideoStartPatch(selection: VideoStartSelection): VideoPatch {
  const patch: VideoPatch = {};
  const brandKitId = picked(selection.brandKitId);
  const lookId = picked(selection.lookId);
  const voiceId = selection.audioTrackId === NOTHING_PICKED ? picked(selection.voiceId) : undefined;
  const presenterId = picked(selection.presenterId);
  const avatarId = picked(selection.avatarId);
  const storyboardId = picked(selection.storyboardId);
  if (storyboardId) patch.storyboardId = storyboardId;
  if (brandKitId) patch.brandKitId = brandKitId;
  if (presenterId) patch.presenterId = presenterId;
  if (avatarId) patch.avatarId = avatarId;
  if (lookId) patch.lookId = lookId;
  if (voiceId) patch.voiceId = voiceId;
  return patch;
}

/** Creates the video, then links the rest of the picks with the endpoints that already exist. */
export async function createVideoFromSelection(
  selection: VideoStartSelection,
): Promise<VideoDetail> {
  let video = await createVideo(buildCreateVideoInput(selection));
  const patch = buildVideoStartPatch(selection);
  if (Object.keys(patch).length > 0) video = await updateVideo(video.id, patch);
  const subtitleStyleId = picked(selection.subtitleStyleId);
  if (subtitleStyleId) await putVideoSubtitles(video.id, { styleId: subtitleStyleId });
  return video;
}
