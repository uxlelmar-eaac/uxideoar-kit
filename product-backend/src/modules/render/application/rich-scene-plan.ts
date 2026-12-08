import type { RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import type { SceneKind } from '../domain/scene-kind';
import { planSceneKinds } from '../domain/scene-kind-planner';

/** Kinds a rich render plans with when the style card names none (or there is no card). */
export const RICH_DEFAULT_KINDS: readonly SceneKind[] = ['motion-graphics', 'whiteboard', 'diagram', 'cartoon', 'still'];

/**
 * A rich render of scenes made before scene kinds existed would draw nothing:
 * when no scene has a kind, the planner gives them one from the style card.
 * Scenes the user typed keep theirs.
 */
export const planRichScenes = async (
  job: RenderJob,
  kindsOf: (styleId: string) => Promise<readonly SceneKind[] | undefined>,
): Promise<readonly RenderScene[] | null> => {
  const scenes = job.scenes;
  if (job.source.animation?.mode !== 'rich' || !scenes || scenes.some((scene) => scene.kind !== undefined)) return scenes;
  const fromCard = job.styleId ? await kindsOf(job.styleId).catch(() => undefined) : undefined;
  return planSceneKinds(scenes, fromCard?.length ? fromCard : RICH_DEFAULT_KINDS);
};
