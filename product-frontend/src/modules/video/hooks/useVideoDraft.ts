'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VideoDetail, VideoPatch } from '../api/videos.api';

/** Edits wait this long after the last change, so typing or dragging sends one request. */
export const AUTOSAVE_MS = 900;

/** Settings edited in place; sources (project, script, track, kit) save at once instead. */
export type VideoDraftPatch = Pick<
  VideoPatch,
  | 'title'
  | 'formats'
  | 'lookId'
  | 'visualStyleId'
  | 'voiceId'
  | 'quality'
  | 'captionStyle'
  | 'cover'
  | 'publish'
  | 'animation'
>;

export type DraftSaveState = 'saved' | 'unsaved' | 'saving';

/**
 * Local edits laid over the server video and saved after a pause. `flush` saves now
 * (Ctrl+S, before a render); whatever is pending is also saved when the workshop closes.
 */
export function useVideoDraft(video: VideoDetail, save: (patch: VideoDraftPatch) => Promise<unknown>) {
  const [pending, setPending] = useState<VideoDraftPatch>({});
  const [saving, setSaving] = useState(false);
  const pendingRef = useRef<VideoDraftPatch>({});
  const timer = useRef<number | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const patch = pendingRef.current;
    if (Object.keys(patch).length === 0) return;
    pendingRef.current = {};
    setSaving(true);
    try {
      await saveRef.current(patch);
    } catch {
      // The caller reports the error; the server value shows again.
    } finally {
      setSaving(false);
      setPending({ ...pendingRef.current });
    }
  }, []);

  const edit = useCallback(
    (patch: VideoDraftPatch) => {
      pendingRef.current = { ...pendingRef.current, ...patch };
      setPending({ ...pendingRef.current });
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS);
    },
    [flush],
  );

  useEffect(
    () => () => {
      if (timer.current === null) return;
      window.clearTimeout(timer.current);
      void saveRef.current(pendingRef.current);
    },
    [],
  );

  const draft: VideoDetail = { ...video, ...pending, title: pending.title ?? video.title };
  const saveState: DraftSaveState = saving ? 'saving' : Object.keys(pending).length > 0 ? 'unsaved' : 'saved';
  return { draft, edit, flush, saveState };
}
