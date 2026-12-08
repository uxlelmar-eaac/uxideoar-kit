'use client';

import { useEffect, useRef } from 'react';
import {
  getProjectArtifactOrNull,
  type StudioProject,
  type StudioProjectDetail,
} from '../api/studio-projects.api';
import { parseStoredScenes } from './storedScenes';
import { sceneFromStored, type StudioScene } from './studioScene';
import type { VideoFormatId } from './videoFormats';

export interface HydratedComposerState {
  scriptText: string;
  scenes: StudioScene[] | null;
  jobId: string | null;
  topic: string;
  styleId: string;
  formatId: VideoFormatId;
}

export type OpenedStudioProject = {
  project: StudioProject;
  composer: HydratedComposerState;
};

/** Soft-read artifact text; missing readyKey → null (API 404). */
export async function readProjectArtifactText(
  projectId: string,
  readyKey: string,
): Promise<string | null> {
  const row = await getProjectArtifactOrNull(projectId, readyKey);
  return row?.textContent ?? null;
}

/** Loads composer fields from project artifacts + detail row. */
export async function hydrateComposerFromProject(
  detail: StudioProjectDetail,
): Promise<HydratedComposerState> {
  const projectId = detail.project.id;
  const [scriptText, scenesRaw, deliveryJobId] = await Promise.all([
    readProjectArtifactText(projectId, 'script.md'),
    readProjectArtifactText(projectId, 'scenes.json'),
    readProjectArtifactText(projectId, 'out/final.mp4'),
  ]);
  const stored = scenesRaw ? parseStoredScenes(scenesRaw) : null;
  return {
    scriptText: scriptText?.trim() ?? '',
    scenes: stored ? stored.map(sceneFromStored) : null,
    jobId: deliveryJobId?.trim() || null,
    topic: detail.project.brief?.trim() || detail.project.title || '',
    styleId: detail.project.styleId,
    formatId: detail.project.formatId as VideoFormatId,
  };
}

/** Project pages live at `/app/studio/<id>`; move the URL there without a navigation. */
export function studioProjectPath(projectId: string): string {
  return `/app/studio/${encodeURIComponent(projectId)}`;
}

/** Keep the address bar on the open project so a reload or a shared link lands here. */
export function syncStudioProjectIdInUrl(projectId: string | null): void {
  if (typeof window === 'undefined' || !projectId) return;
  const target = studioProjectPath(projectId);
  if (window.location.pathname === target) return;
  const url = new URL(window.location.href);
  url.pathname = target;
  url.searchParams.delete('projectId');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

type ComposerSetters = {
  setStyleId: (id: string) => void;
  setFormatId: (id: VideoFormatId) => void;
  setScriptText: (text: string) => void;
  setScenes: (scenes: StudioScene[] | null) => void;
  setJobId: (id: string | null) => void;
  setTopic: (topic: string) => void;
};

/** One-shot open of the routed project into composer state; `onOpened` runs after the setters. */
export function useOpenStudioProject(
  projectId: string | null,
  openProject: (projectId: string) => Promise<OpenedStudioProject | null>,
  setters: ComposerSetters,
  onOpened?: () => void,
): void {
  const openedId = useRef<string | null>(null);
  const openRef = useRef(openProject);
  openRef.current = openProject;
  const settersRef = useRef(setters);
  settersRef.current = setters;
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;
  // Keyed on the id only: a cancelled run (StrictMode remount, unmount) clears the mark
  // so the next run opens again instead of leaving the composer empty.
  useEffect(() => {
    if (!projectId || openedId.current === projectId) return;
    openedId.current = projectId;
    let cancelled = false;
    void openRef.current(projectId).then((opened) => {
      if (cancelled || !opened) return;
      const next = settersRef.current;
      next.setStyleId(opened.composer.styleId);
      next.setFormatId(opened.composer.formatId);
      next.setScriptText(opened.composer.scriptText);
      next.setScenes(opened.composer.scenes);
      next.setJobId(opened.composer.jobId);
      next.setTopic(opened.composer.topic);
      onOpenedRef.current?.();
    });
    return () => {
      cancelled = true;
      openedId.current = null;
    };
  }, [projectId]);
}

export type { StudioProject };
