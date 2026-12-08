import { useCallback, useEffect, useRef, useState } from 'react';
import { updateAudioTrack, type AudioTrackDetail, type TrackBlock } from '../api/audio-tracks.api';
import { useAudioTrackActions } from './useAudioTrack';

/** Typing pauses this long before the narration texts are saved. */
const AUTOSAVE_MS = 900;

export type SaveState = 'saved' | 'unsaved' | 'saving';

/**
 * Local copy of the narration blocks, saved after a pause in typing. Server changes
 * (script sync, restore) replace it only while there is nothing unsaved.
 */
export function useAutosavedTrackBlocks(track: AudioTrackDetail, onError: (error: Error) => void) {
  const { update } = useAudioTrackActions(track.id);
  const [blocks, setBlocks] = useState<TrackBlock[]>(track.blocks);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const latest = useRef(track.blocks);
  const timer = useRef<number | null>(null);
  const dirty = useRef(false);
  const serverJson = JSON.stringify(track.blocks);

  useEffect(() => {
    if (dirty.current) return;
    const server = JSON.parse(serverJson) as TrackBlock[];
    latest.current = server;
    setBlocks(server);
  }, [serverJson]);

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const save = useCallback(
    async (next: TrackBlock[]) => {
      clearTimer();
      setSaveState('saving');
      try {
        await update.mutateAsync({ blocks: next });
        if (JSON.stringify(latest.current) === JSON.stringify(next)) {
          dirty.current = false;
          setSaveState('saved');
        }
      } catch (error) {
        setSaveState('unsaved');
        onError(error as Error);
      }
    },
    [update, onError],
  );

  const editText = (blockId: string, text: string) => {
    const next = latest.current.map((block) => (block.id === blockId ? { ...block, text } : block));
    latest.current = next;
    dirty.current = true;
    setBlocks(next);
    setSaveState('unsaved');
    clearTimer();
    timer.current = window.setTimeout(() => void save(next), AUTOSAVE_MS);
  };

  /** Saves pending edits now, before a take reads the stored text. */
  const flush = async () => {
    if (dirty.current) await save(latest.current);
  };

  useEffect(
    () => () => {
      if (timer.current !== null && dirty.current) {
        window.clearTimeout(timer.current);
        void updateAudioTrack(track.id, { blocks: latest.current }).catch(() => undefined);
      }
    },
    [track.id],
  );

  return { blocks, editText, flush, saveState };
}
