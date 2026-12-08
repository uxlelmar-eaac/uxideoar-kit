import type { StoryboardSummary, StoryboardVersionOrigin } from '../api/storyboards.api';

export const STORYBOARD_LIST_HREF = '/app/studio/escenas';
export const storyboardHref = (id: string) => `${STORYBOARD_LIST_HREF}/${id}`;

export const STORYBOARD_VERSION_ORIGIN_LABEL: Record<StoryboardVersionOrigin, string> = {
  manual: 'Guardada a mano',
  illustrate: 'Antes de regenerar',
  sync: 'Antes de traer el guion',
  restore: 'Antes de restaurar',
};

export function storyboardSubtitle(storyboard: StoryboardSummary): string {
  return [
    `${storyboard.sceneCount} escenas`,
    `${storyboard.illustratedCount}/${storyboard.sceneCount} con imagen`,
    storyboard.script ? `guion «${storyboard.script.title}»` : null,
    storyboard.projectCount > 0 ? `${storyboard.projectCount} videos` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
