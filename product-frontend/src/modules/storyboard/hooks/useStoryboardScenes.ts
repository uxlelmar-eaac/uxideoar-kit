'use client';

import { useCallback, useState } from 'react';
import { useDebouncedSave, type SceneSaveStatus } from '@/modules/studio/hooks/useScenesAutosave';
import { useScenesState, type SceneActions } from '@/modules/studio/hooks/useScenesState';
import { sceneFromStored, sceneToStored, type StoredScene, type StudioScene } from '@/modules/studio/lib/studioScene';
import type { StoryboardDetail, StoryboardPatch } from '../api/storyboards.api';

/**
 * The scenes being edited, kept locally and saved a moment after each change.
 * Server answers (illustrate, restore, script sync) come back through `actions`.
 */
export function useStoryboardScenes({
  storyboard,
  save,
  paused,
}: {
  storyboard: StoryboardDetail;
  save: (patch: StoryboardPatch) => Promise<unknown>;
  paused: boolean;
}): { scenes: StudioScene[]; actions: SceneActions; saveStatus: SceneSaveStatus; flush: () => Promise<void> } {
  const { scenes, actions } = useScenesState(storyboard.scenes);
  const current = scenes ?? [];
  const content = JSON.stringify(current.map(sceneToStored));
  const [stored] = useState(content);
  const write = useCallback(
    (_id: string, text: string) =>
      save({ scenes: (JSON.parse(text) as StoredScene[]).map(sceneFromStored) }),
    [save],
  );
  const saveStatus = useDebouncedSave({ target: storyboard.id, content, save: write, paused, stored });
  const flush = useCallback(async () => {
    if (saveStatus === 'pending' || saveStatus === 'error') await write(storyboard.id, content);
  }, [saveStatus, write, storyboard.id, content]);
  return { scenes: current, actions, saveStatus, flush };
}
