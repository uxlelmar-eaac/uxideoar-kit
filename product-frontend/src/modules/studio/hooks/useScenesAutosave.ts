'use client';

import { useEffect, useRef, useState } from 'react';
import { upsertProjectArtifact } from '../api/studio-projects.api';
import { scenesArtifactWrite } from '../lib/persistStudioScriptArtifacts';
import type { StudioScene } from '../lib/studioScene';

export type SceneSaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export const AUTOSAVE_DELAY_MS = 1_500;
export const AUTOSAVE_RETRY_MS = 5_000;

/**
 * Saves `content` under `target` a moment after the last change and retries
 * on failure; `null` content or target saves nothing. `stored` is what the
 * server already has, so opening something does not save it again.
 */
export function useDebouncedSave({
  target,
  content,
  save,
  paused = false,
  stored,
}: {
  target: string | null;
  content: string | null;
  save: (target: string, content: string) => Promise<unknown>;
  paused?: boolean;
  stored?: string;
}): SceneSaveStatus {
  const [status, setStatus] = useState<SceneSaveStatus>('idle');
  const [attempt, setAttempt] = useState(0);
  const lastSaved = useRef<{ target: string; content: string } | null>(
    target && stored !== undefined ? { target, content: stored } : null,
  );
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!target || content === null) return;
    const saved = lastSaved.current;
    if (saved && saved.target === target && saved.content === content) return;
    setStatus('pending');
    if (paused) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      setStatus('saving');
      saveRef
        .current(target, content)
        .then(() => {
          lastSaved.current = { target, content };
          if (!cancelled) setStatus('saved');
        })
        .catch(() => {
          if (cancelled) return;
          setStatus('error');
          retry = setTimeout(() => setAttempt(value => value + 1), AUTOSAVE_RETRY_MS);
        });
    }, AUTOSAVE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (retry) clearTimeout(retry);
    };
  }, [target, content, paused, attempt]);

  return status;
}

const saveProjectScenes = (projectId: string, content: string) =>
  upsertProjectArtifact(projectId, { readyKey: 'scenes.json', kind: 'json', textContent: content });

/**
 * Saves `scenes.json` a moment after the last edit, so a reload never loses
 * the storyboard. Waits while the agent is working: it writes the same file.
 */
export function useScenesAutosave({
  projectId,
  scenes,
  paused = false,
}: {
  projectId: string | null;
  scenes: readonly StudioScene[] | null;
  paused?: boolean;
}): SceneSaveStatus {
  const content = scenesArtifactWrite(scenes)?.textContent ?? null;
  return useDebouncedSave({ target: projectId, content, save: saveProjectScenes, paused });
}
