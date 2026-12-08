import type { StagesProgress } from '../api/styles.api';

export type StudioSectionId = 'idea' | 'script' | 'sound' | 'scenes' | 'video';

export type StudioSectionState = 'done' | 'current' | 'upcoming';

export interface StudioSection {
  readonly id: StudioSectionId;
  readonly label: string;
  readonly hint: string;
  /** Project artifacts that mark this section's stages (see the style card stages). */
  readonly readyKeys: readonly string[];
}

/** The five project sections, in the order the agent works through them. */
export const STUDIO_SECTIONS: readonly StudioSection[] = [
  { id: 'idea', label: 'Investigación', hint: 'El tema del video y las fuentes que se usan.', readyKeys: ['research.md', 'brief.md'] },
  { id: 'script', label: 'Guion', hint: 'El texto que se narra, con su tono y duración.', readyKeys: ['script.md'] },
  { id: 'sound', label: 'Voz y música', hint: 'Quién narra y qué suena de fondo.', readyKeys: ['narration.wav'] },
  { id: 'scenes', label: 'Escenas', hint: 'Cómo se ve cada parte del guion.', readyKeys: ['scenes.json'] },
  {
    id: 'video',
    label: 'Video',
    hint: 'Lo que lleva el video, su formato, el render y la descarga.',
    readyKeys: ['out/final.mp4', 'cover.png'],
  },
];

/** The five sections are always there: sequential, but any can be opened at any time. */
const ALWAYS_VISIBLE: readonly StudioSectionId[] = ['idea', 'script', 'sound', 'scenes', 'video'];

const hasStages = (progress: StagesProgress | null): progress is StagesProgress =>
  Boolean(progress && Array.isArray(progress.stages) && progress.stages.length > 0);

export function isStudioSectionId(value: string | null | undefined): value is StudioSectionId {
  return STUDIO_SECTIONS.some((section) => section.id === value);
}

export function getStudioSection(id: StudioSectionId): StudioSection {
  return STUDIO_SECTIONS.find((section) => section.id === id) ?? STUDIO_SECTIONS[0];
}

/** Sections shown for this project: the style's stages plus the editing basics. */
export function visibleStudioSections(progress: StagesProgress | null): StudioSection[] {
  if (!hasStages(progress)) return [...STUDIO_SECTIONS];
  const readyKeys = new Set(progress.stages.map((stage) => stage.readyKey));
  return STUDIO_SECTIONS.filter(
    (section) =>
      ALWAYS_VISIBLE.includes(section.id) || section.readyKeys.some((key) => readyKeys.has(key)),
  );
}

export function studioSectionState(
  section: StudioSection,
  progress: StagesProgress | null,
): StudioSectionState {
  if (!hasStages(progress)) return 'upcoming';
  const own = progress.stages.filter((stage) => section.readyKeys.includes(stage.readyKey));
  if (own.length === 0) return 'upcoming';
  if (own.every((stage) => stage.done || stage.status === 'skipped')) return 'done';
  const current = progress.stages.at(progress.current);
  if (progress.current >= 0 && current && section.readyKeys.includes(current.readyKey)) {
    return 'current';
  }
  return own.some((stage) => stage.status === 'running' || stage.status === 'waiting')
    ? 'current'
    : 'upcoming';
}

/** Where to land when the project opens: the stage the agent is on, else the start. */
export function defaultStudioSection(progress: StagesProgress | null): StudioSectionId {
  const sections = visibleStudioSections(progress);
  const current = sections.find((section) => studioSectionState(section, progress) === 'current');
  if (current) return current.id;
  const pending = sections.find((section) => studioSectionState(section, progress) !== 'done');
  return pending?.id ?? 'idea';
}

/** Next visible section after `id`, or null on the last one. */
export function nextStudioSection(
  id: StudioSectionId,
  progress: StagesProgress | null,
): StudioSection | null {
  const sections = visibleStudioSections(progress);
  const index = sections.findIndex((section) => section.id === id);
  return index >= 0 ? (sections.at(index + 1) ?? null) : null;
}
