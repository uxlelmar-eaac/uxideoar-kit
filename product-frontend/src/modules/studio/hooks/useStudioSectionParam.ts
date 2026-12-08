'use client';

import { useCallback, useEffect, useState } from 'react';
import type { StagesProgress } from '../api/styles.api';
import {
  defaultStudioSection,
  isStudioSectionId,
  type StudioSectionId,
} from '../lib/studioSections';

const SECTION_PARAM = 'etapa';

function readSectionParam(): StudioSectionId | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get(SECTION_PARAM);
  return isStudioSectionId(value) ? value : null;
}

function writeSectionParam(id: StudioSectionId): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.get(SECTION_PARAM) === id) return;
  url.searchParams.set(SECTION_PARAM, id);
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Open project section, kept in `?etapa=` so a reload or a shared link lands on it.
 * Without a choice, it follows the stage the agent is working on.
 */
export function useStudioSectionParam(
  progress: StagesProgress | null,
): [StudioSectionId, (id: StudioSectionId) => void] {
  const [chosen, setChosen] = useState<StudioSectionId | null>(null);

  useEffect(() => {
    const fromUrl = readSectionParam();
    if (fromUrl) setChosen(fromUrl);
  }, []);

  const select = useCallback((id: StudioSectionId) => {
    setChosen(id);
    writeSectionParam(id);
  }, []);

  return [chosen ?? defaultStudioSection(progress), select];
}
