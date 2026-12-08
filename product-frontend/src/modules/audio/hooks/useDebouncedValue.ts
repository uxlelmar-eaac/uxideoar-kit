import { useEffect, useRef, useState } from 'react';

/** Sliders save after this pause, so dragging sends one request. */
const COMMIT_MS = 500;

/**
 * Local copy of a server value that commits after a pause. A new server value
 * replaces the local one only while nothing is waiting to be committed.
 */
export function useDebouncedValue<T>(server: T, commit: (value: T) => void) {
  const [value, setValue] = useState<T>(server);
  const timer = useRef<number | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const serverJson = JSON.stringify(server);

  useEffect(() => {
    if (timer.current !== null) return;
    setValue(JSON.parse(serverJson) as T);
  }, [serverJson]);

  const pending = useRef<T>(server);
  useEffect(
    () => () => {
      if (timer.current === null) return;
      window.clearTimeout(timer.current);
      commitRef.current(pending.current);
    },
    [],
  );

  const change = (next: T) => {
    pending.current = next;
    setValue(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      commitRef.current(next);
    }, COMMIT_MS);
  };

  return [value, change] as const;
}
