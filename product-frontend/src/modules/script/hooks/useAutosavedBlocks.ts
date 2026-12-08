import { useCallback, useEffect, useRef, useState } from 'react';
import { updateScript, type ScriptBlock, type ScriptDetail, type VersionOrigin } from '../api/scripts.api';
import { useScriptActions } from './useScript';

/** Typing pauses this long before the blocks are saved. */
const AUTOSAVE_MS = 900;

const sameBlocks = (left: readonly ScriptBlock[], right: readonly ScriptBlock[]) =>
  JSON.stringify(left) === JSON.stringify(right);

export type SaveState = 'saved' | 'unsaved' | 'saving';

/**
 * Local copy of the blocks, saved after a pause in typing. Server changes
 * (AI draft, restore) replace it only while there is nothing unsaved.
 */
export function useAutosavedBlocks(script: ScriptDetail, onError: (error: Error) => void) {
  const actions = useScriptActions(script.id);
  const [blocks, setBlocks] = useState<ScriptBlock[]>(script.blocks);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const latest = useRef(script.blocks);
  const timer = useRef<number | null>(null);
  const dirty = useRef(false);
  const serverJson = JSON.stringify(script.blocks);

  useEffect(() => {
    if (dirty.current) return;
    const server = JSON.parse(serverJson) as ScriptBlock[];
    latest.current = server;
    setBlocks(server);
  }, [serverJson]);

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const save = useCallback(
    async (next: ScriptBlock[], snapshot?: { origin: VersionOrigin; label: string }) => {
      clearTimer();
      setSaveState('saving');
      try {
        await actions.update.mutateAsync({ blocks: next, ...(snapshot ? { snapshot } : {}) });
        if (sameBlocks(latest.current, next)) {
          dirty.current = false;
          setSaveState('saved');
        }
      } catch (error) {
        setSaveState('unsaved');
        onError(error as Error);
      }
    },
    [actions.update, onError],
  );

  const edit = (next: ScriptBlock[]) => {
    latest.current = next;
    dirty.current = true;
    setBlocks(next);
    setSaveState('unsaved');
    clearTimer();
    timer.current = window.setTimeout(() => void save(next), AUTOSAVE_MS);
  };

  const apply = (next: ScriptBlock[], label: string, origin: VersionOrigin) => {
    latest.current = next;
    dirty.current = true;
    setBlocks(next);
    void save(next, { origin, label });
  };

  /** Saves pending edits now (before an AI action reads the stored text). */
  const flush = async () => {
    if (dirty.current) await save(latest.current);
  };

  useEffect(
    () => () => {
      if (timer.current !== null && dirty.current) {
        window.clearTimeout(timer.current);
        void updateScript(script.id, { blocks: latest.current }).catch(() => undefined);
      }
    },
    [script.id],
  );

  return { blocks, edit, apply, flush, saveState };
}
