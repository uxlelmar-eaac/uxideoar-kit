'use client';

import { useCallback, useMemo, useReducer } from 'react';
import { scenesReducer, type ScenesAction, type ScenesState } from '../lib/scenesReducer';
import type { StoredScene, StudioScene } from '../lib/studioScene';

export type SceneActions = {
  replace: (scenes: ScenesState) => void;
  splitFromScript: (script: string) => void;
  add: (afterId?: string) => void;
  remove: (id: string) => void;
  reorder: (from: number, to: number) => void;
  update: (id: string, patch: Partial<Omit<StudioScene, 'id' | 'history'>>) => void;
  split: (id: string, at: number) => void;
  mergeWithNext: (id: string) => void;
  duplicate: (id: string) => void;
  setBackground: (id: string, assetId: number | null) => void;
  addVariants: (id: string, assetIds: number[]) => void;
  distributePhotos: (assetIds: number[]) => void;
  /** Stills painted on the server, matched by scene id; text edits made meanwhile stay. */
  applyImages: (scenes: readonly StoredScene[]) => void;
};

/** The storyboard as one list of scenes; `null` while the script is one block. */
export function useScenesState(initial: ScenesState = null) {
  const [scenes, dispatch] = useReducer(scenesReducer, initial);
  const send = useCallback((action: ScenesAction) => dispatch(action), []);
  const actions = useMemo<SceneActions>(
    () => ({
      replace: next => send({ type: 'replace', scenes: next }),
      splitFromScript: script => send({ type: 'splitFromScript', script }),
      add: afterId => send({ type: 'add', afterId }),
      remove: id => send({ type: 'remove', id }),
      reorder: (from, to) => send({ type: 'reorder', from, to }),
      update: (id, patch) => send({ type: 'update', id, patch }),
      split: (id, at) => send({ type: 'split', id, at }),
      mergeWithNext: id => send({ type: 'mergeWithNext', id }),
      duplicate: id => send({ type: 'duplicate', id }),
      setBackground: (id, assetId) => send({ type: 'setBackground', id, assetId }),
      addVariants: (id, assetIds) => send({ type: 'addVariants', id, assetIds }),
      distributePhotos: assetIds => send({ type: 'distributePhotos', assetIds }),
      applyImages: scenes => send({ type: 'applyImages', scenes }),
    }),
    [send],
  );
  return { scenes, actions };
}
