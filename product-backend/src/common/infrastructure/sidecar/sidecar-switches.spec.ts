import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sidecarEndpointFromEnv } from './sidecar-job.client';
import {
  isSidecarSwitchedOff,
  setSidecarEnabled,
  setSidecarSwitchesFile,
} from './sidecar-switches';

describe('sidecar switches', () => {
  let folder: string;
  let file: string;
  const previousUrl = process.env.MATTE_URL;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'sidecar-switches-'));
    file = join(folder, 'nested', 'sidecar-switches.json');
    setSidecarSwitchesFile(file);
    process.env.MATTE_URL = 'http://matte:4410/';
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
    if (previousUrl === undefined) delete process.env.MATTE_URL;
    else process.env.MATTE_URL = previousUrl;
  });

  it('turns a configured engine off and back on without touching its URL', () => {
    expect(sidecarEndpointFromEnv('MATTE_URL', 'MATTE_TOKEN')?.baseUrl).toBe(
      'http://matte:4410',
    );

    setSidecarEnabled('MATTE_URL', false);
    expect(isSidecarSwitchedOff('MATTE_URL')).toBe(true);
    expect(sidecarEndpointFromEnv('MATTE_URL', 'MATTE_TOKEN')).toBeNull();

    setSidecarEnabled('MATTE_URL', true);
    expect(sidecarEndpointFromEnv('MATTE_URL', 'MATTE_TOKEN')).not.toBeNull();
  });

  it('remembers the choice after a restart', () => {
    setSidecarEnabled('GPU_WORKER_URL', false);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      off: ['GPU_WORKER_URL'],
    });

    setSidecarSwitchesFile(file);
    expect(isSidecarSwitchedOff('GPU_WORKER_URL')).toBe(true);
    expect(isSidecarSwitchedOff('MATTE_URL')).toBe(false);
  });
});
