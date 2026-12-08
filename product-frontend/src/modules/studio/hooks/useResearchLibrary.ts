'use client';

import { useQuery } from '@tanstack/react-query';
import { getProjectArtifactOrNull, listStudioProjects } from '../api/studio-projects.api';

/** How many recent projects are checked for a reusable research. */
const RESEARCH_LIBRARY_LIMIT = 20;
const RESEARCH_KEYS = ['research.md', 'brief.md'] as const;

export interface LibraryResearch {
  projectId: string;
  projectTitle: string;
  readyKey: string;
  markdown: string;
  updatedAt: string;
}

async function loadResearchLibrary(excludeProjectId: string | null): Promise<LibraryResearch[]> {
  const projects = (await listStudioProjects())
    .filter((project) => project.id !== excludeProjectId && !project.researchId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, RESEARCH_LIBRARY_LIMIT);
  const found = await Promise.all(
    projects.map(async (project): Promise<LibraryResearch | null> => {
      for (const readyKey of RESEARCH_KEYS) {
        const artifact = await getProjectArtifactOrNull(project.id, readyKey);
        const markdown = artifact?.textContent?.trim();
        if (markdown) {
          return {
            projectId: project.id,
            projectTitle: project.title,
            readyKey,
            markdown,
            updatedAt: project.updatedAt,
          };
        }
      }
      return null;
    }),
  );
  return found.filter((item): item is LibraryResearch => item !== null);
}

/** Research written inside the user's other projects (not yet in the workshop), newest first. */
export function useResearchLibrary(excludeProjectId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['studio-research-library', excludeProjectId],
    queryFn: () => loadResearchLibrary(excludeProjectId),
    enabled,
    staleTime: 60_000,
  });
}
