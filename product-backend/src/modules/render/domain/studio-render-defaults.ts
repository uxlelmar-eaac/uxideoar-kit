import { stripCitations } from '../../creative/domain/creative-guidance';
import type { CreateRenderJobCommand } from '../application/render-job.command';
import { parseBrand, type RenderBrand } from './render-finish';
import { isNarrationVoiceRef } from '../../voices/domain/voice-profile';
import type { RenderSubtitles } from './render-subtitles';

/** The default brand kit columns a studio render reads. */
export interface DefaultKit {
  readonly logoAssetId: number | null;
  readonly logoPosition: string;
  readonly logoOpacity: number;
  readonly logoScale: number;
  readonly introAssetId: number | null;
  readonly outroAssetId: number | null;
  readonly primaryColor: string | null;
  readonly accentColor: string | null;
  readonly fontFamily: string | null;
  readonly defaultVoiceId: string | null;
}

export interface ProjectPresenter {
  readonly voiceProvider: string;
  readonly voiceId: string;
  readonly portraitAssetId: number | null;
}

export interface StudioDefaultsInput {
  readonly kit: DefaultKit | null;
  readonly presenter: ProjectPresenter | null;
  /** GPU talking head available: the portrait speaks; otherwise it is a still. */
  readonly gpuAvatar: boolean;
  readonly projectTitle: string | null;
  /** Narration made with the presenter's own (ElevenLabs) voice. */
  readonly presenterNarrationAssetId: number | null;
  /** The kit's subtitle style (or Clásico in the kit font), resolved by the subtitles module. */
  readonly subtitles?: RenderSubtitles | null;
}

/** Catalog voices and library voices (`lib:<id>`); ElevenLabs ids are not narrated here. */
const isEdgeVoice = (id: string | null | undefined): id is string =>
  isNarrationVoiceRef(id);

/** `[n]` marks stay in the script the user reads, never in what is narrated or drawn. */
export const withoutCitations = (
  command: CreateRenderJobCommand,
): CreateRenderJobCommand => ({
  ...command,
  scriptText: stripCitations(command.scriptText),
  ...(command.scenes
    ? {
        scenes: command.scenes.map(scene =>
          scene.text ? { ...scene, text: stripCitations(scene.text) } : scene,
        ),
      }
    : {}),
});

const kitBrand = (kit: DefaultKit): RenderBrand | null =>
  parseBrand({
    logoAssetId: kit.logoAssetId,
    logoPosition: kit.logoPosition,
    logoOpacity: kit.logoOpacity,
    logoScale: kit.logoScale,
    introAssetId: kit.introAssetId,
    outroAssetId: kit.outroAssetId,
    primaryColor: kit.primaryColor,
    accentColor: kit.accentColor,
  });

/**
 * A studio render with no finish of its own takes the default brand kit (logo,
 * intro, outro, subtitle style, cover title) and the project's
 * presenter (voice and portrait). Anything the request already sets wins.
 */
export const applyStudioDefaults = (
  command: CreateRenderJobCommand,
  input: StudioDefaultsInput,
): CreateRenderJobCommand => {
  const finish = { ...(command.finish ?? {}) };
  const { kit, presenter } = input;
  if (kit) {
    if (finish.brand === undefined) finish.brand = kitBrand(kit);
    if (finish.captionStyle === undefined && input.subtitles)
      finish.captionStyle = input.subtitles;
    if (finish.cover === undefined && input.projectTitle) {
      finish.cover = {
        atMs: null,
        assetId: null,
        title: coverTitleOf(input.projectTitle),
      };
    }
  }
  let voiceId = command.voiceId ?? null;
  let narrationAssetId = command.narrationAssetId ?? null;
  if (
    presenter?.voiceProvider === 'edge' &&
    isEdgeVoice(presenter.voiceId) &&
    narrationAssetId === null
  ) {
    voiceId = presenter.voiceId;
  } else if (
    input.presenterNarrationAssetId !== null &&
    narrationAssetId === null
  ) {
    narrationAssetId = input.presenterNarrationAssetId;
  } else if (!voiceId && kit && isEdgeVoice(kit.defaultVoiceId)) {
    voiceId = kit.defaultVoiceId;
  }
  const scenes = presenter?.portraitAssetId
    ? withPresenterPortrait(command, presenter.portraitAssetId, input.gpuAvatar)
    : command.scenes;
  return {
    ...command,
    voiceId,
    narrationAssetId,
    ...(scenes ? { scenes } : {}),
    ...(Object.keys(finish).length > 0 ? { finish } : {}),
  };
};

/**
 * The presenter opens and closes the video. With the GPU worker the portrait
 * becomes a talking head; without it, the portrait is the still of those scenes.
 */
const withPresenterPortrait = (
  command: CreateRenderJobCommand,
  portraitAssetId: number,
  gpuAvatar: boolean,
) => {
  const scenes = command.scenes;
  if (!scenes || scenes.length === 0) return scenes;
  const ends = new Set([0, scenes.length - 1]);
  return scenes.map((scene, index) => {
    if (!ends.has(index)) return scene;
    if (gpuAvatar) {
      return {
        ...scene,
        kind: 'avatar',
        spec: { presenter: 'portrait', portraitAssetId },
      };
    }
    return scene.backgroundId
      ? scene
      : { ...scene, backgroundId: portraitAssetId };
  });
};

/** A project title cut to 80 characters on a word boundary, never mid-word. */
export const coverTitleOf = (title: string): string => {
  const clean = title.trim();
  if (clean.length <= 80) return clean;
  const cut = clean.slice(0, 81).replace(/\s+\S*$/, '');
  return `${cut.replace(/[\s,;:.-]+$/, '')}…`;
};
