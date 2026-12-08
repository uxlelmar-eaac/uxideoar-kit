import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * ROOT can turn a configured sidecar off without touching the .env: the
 * engine then behaves as if its URL were not set. Kept in memory so
 * `sidecarEndpointFromEnv` stays synchronous, and mirrored to a small JSON
 * file so the choice survives a restart on this machine.
 */

const DEFAULT_SWITCHES_FILE = join(
  process.cwd(),
  'storage',
  'preparation',
  'sidecar-switches.json',
);

const switchedOffUrlVars = new Set<string>();
let switchesFile = DEFAULT_SWITCHES_FILE;
let isLoaded = false;

const readSwitchedOff = (file: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const off = (parsed as { off?: unknown })?.off;
    return Array.isArray(off)
      ? off.filter((name): name is string => typeof name === 'string')
      : [];
  } catch {
    return [];
  }
};

const ensureLoaded = (): void => {
  if (isLoaded) return;
  isLoaded = true;
  for (const name of readSwitchedOff(switchesFile))
    switchedOffUrlVars.add(name);
};

/** Tests point the store at a temporary file; resets the in-memory copy. */
export const setSidecarSwitchesFile = (file: string): void => {
  switchesFile = file;
  switchedOffUrlVars.clear();
  isLoaded = false;
};

export const isSidecarSwitchedOff = (urlVar: string): boolean => {
  ensureLoaded();
  return switchedOffUrlVars.has(urlVar);
};

export const switchedOffSidecars = (): readonly string[] => {
  ensureLoaded();
  return [...switchedOffUrlVars].sort();
};

/** Atomic write: a crash mid-save never leaves a half-written file. */
export const setSidecarEnabled = (urlVar: string, isEnabled: boolean): void => {
  ensureLoaded();
  if (isEnabled) switchedOffUrlVars.delete(urlVar);
  else switchedOffUrlVars.add(urlVar);
  mkdirSync(dirname(switchesFile), { recursive: true });
  const temporaryFile = `${switchesFile}.tmp`;
  writeFileSync(
    temporaryFile,
    JSON.stringify({ off: switchedOffSidecars() }, null, 2),
  );
  renameSync(temporaryFile, switchesFile);
};
