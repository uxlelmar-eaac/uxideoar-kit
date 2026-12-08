import { renderArtifactUrl } from '../api/render-jobs.api';
import {
  getProjectArtifactOrNull,
  getProjectStages,
  listStudioProjects,
  type StudioProject,
} from '../api/studio-projects.api';
import type { StagesProgress } from '../api/styles.api';
import { getStudioSection, type StudioSectionId } from './studioSections';
import { parseStoredScenes, type StoredScene } from './storedScenes';

/** How many recent projects each studio library page reads. */
const STUDIO_LIBRARY_PROJECT_LIMIT = 30;

export interface StudioLibraryRoute {
  readonly sectionId: StudioSectionId;
  readonly href: string;
  readonly label: string;
  readonly subtitle: string;
}

/** The studio split into five pages, one per project section, across all projects. */
export const STUDIO_LIBRARY_ROUTES: readonly StudioLibraryRoute[] = [
  {
    sectionId: 'idea',
    href: '/app/studio/investigacion',
    label: 'Investigación',
    subtitle: 'Las investigaciones y briefs de tus proyectos, listos para reusar en otro guion.',
  },
  {
    sectionId: 'script',
    href: '/app/studio/guion',
    label: 'Guion',
    subtitle: 'Los guiones escritos en cada proyecto, con su largo y duración estimada.',
  },
  {
    sectionId: 'sound',
    href: '/app/studio/voz-y-musica',
    label: 'Voz y música',
    subtitle: 'Tus audios (narraciones y música) y la voz elegida en cada proyecto.',
  },
  {
    sectionId: 'scenes',
    href: '/app/studio/escenas',
    label: 'Escenas',
    subtitle: 'Cómo se ve cada video: sus escenas con texto e imagen.',
  },
  {
    sectionId: 'video',
    href: '/app/studio/videos',
    label: 'Videos',
    subtitle: 'El video final de cada proyecto, con su portada y descarga.',
  },
];

export function getStudioLibraryRoute(sectionId: StudioSectionId): StudioLibraryRoute {
  return STUDIO_LIBRARY_ROUTES.find((route) => route.sectionId === sectionId) ?? STUDIO_LIBRARY_ROUTES[0];
}

export interface StudioLibraryEntry {
  project: StudioProject;
  /** Link to this section inside the project. */
  href: string;
  isReady: boolean;
  /** Markdown of the research or the script, when the section is text. */
  text: string | null;
  scenes: StoredScene[] | null;
  videoUrl: string | null;
  coverUrl: string | null;
}

const studioSectionHref = (projectId: string, sectionId: StudioSectionId): string =>
  `/app/studio/${encodeURIComponent(projectId)}?etapa=${sectionId}`;

const isStageReady = (progress: StagesProgress | null, readyKeys: readonly string[]): boolean =>
  Boolean(progress?.stages.some((stage) => readyKeys.includes(stage.readyKey) && stage.done));

async function readFirstText(projectId: string, readyKeys: readonly string[]): Promise<string | null> {
  for (const readyKey of readyKeys) {
    const text = (await getProjectArtifactOrNull(projectId, readyKey))?.textContent?.trim();
    if (text) return text;
  }
  return null;
}

/** Final video and cover: the render job linked to the project's video stages. */
async function readVideoUrls(
  projectId: string,
  progress: StagesProgress | null,
): Promise<{ videoUrl: string | null; coverUrl: string | null }> {
  const stageJobId = (readyKey: string) =>
    progress?.stages.find((stage) => stage.readyKey === readyKey && stage.job?.status === 'SUCCEEDED')?.job?.id ??
    null;
  const videoJobId =
    stageJobId('out/final.mp4') ?? (await getProjectArtifactOrNull(projectId, 'out/final.mp4'))?.textContent?.trim();
  const coverJobId = stageJobId('cover.png') ?? videoJobId;
  return {
    videoUrl: videoJobId ? renderArtifactUrl(videoJobId, 'VIDEO') : null,
    coverUrl: coverJobId ? renderArtifactUrl(coverJobId, 'THUMBNAIL') : null,
  };
}

async function loadEntry(project: StudioProject, sectionId: StudioSectionId): Promise<StudioLibraryEntry> {
  const { readyKeys } = getStudioSection(sectionId);
  const progress = await getProjectStages(project.id).catch(() => null);
  const entry: StudioLibraryEntry = {
    project,
    href: studioSectionHref(project.id, sectionId),
    isReady: isStageReady(progress, readyKeys),
    text: null,
    scenes: null,
    videoUrl: null,
    coverUrl: null,
  };
  if (sectionId === 'idea' || sectionId === 'script') {
    entry.text = await readFirstText(project.id, readyKeys);
    entry.isReady = entry.isReady || entry.text !== null;
  } else if (sectionId === 'scenes') {
    const raw = await readFirstText(project.id, readyKeys);
    entry.scenes = raw ? parseStoredScenes(raw) : null;
    entry.isReady = entry.isReady || entry.scenes !== null;
  } else if (sectionId === 'video') {
    Object.assign(entry, await readVideoUrls(project.id, progress));
    entry.isReady = entry.isReady || entry.videoUrl !== null;
  }
  return entry;
}

/** One entry per recent project for the given section, newest first. */
export async function loadStudioLibrary(sectionId: StudioSectionId): Promise<StudioLibraryEntry[]> {
  const projects = (await listStudioProjects())
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, STUDIO_LIBRARY_PROJECT_LIMIT);
  return Promise.all(projects.map((project) => loadEntry(project, sectionId)));
}
