import { describe, expect, it } from 'vitest';
import { renderFailureKind, renderFailureMessage } from './renderFailureMessage';

describe('renderFailureKind', () => {
  it.each([
    ['edge-tts exited with code 1: 403 Forbidden', 'voice'],
    ['Could not measure narration duration for /tmp/a.mp3', 'voice'],
    ['ffmpeg exited with code 1: Invalid argument', 'engine'],
    ['MISSING_VIDEO_ARTIFACT: a successful job needs at least one VIDEO artifact', 'engine'],
    ["ENOENT: no such file or directory, open '/var/assets/7/a.png'", 'missingFile'],
    ['ENOSPC: no space left on device', 'disk'],
    ['ffmpeg killed with SIGKILL after timeout', 'timeout'],
    ['El render se interrumpió (el servidor se reinició o dejó de responder). Reinténtalo.', 'interrupted'],
    ['Render interrupted by a restart', 'interrupted'],
    ['Something odd', 'engine'],
    [null, 'unknown'],
    ['  ', 'unknown'],
  ])('%s → %s', (reason, kind) => {
    expect(renderFailureKind(reason)).toBe(kind);
  });
});

describe('renderFailureMessage', () => {
  it('keeps the raw reason as the technical detail', () => {
    const result = renderFailureMessage('edge-tts exited with code 1');
    expect(result.message).toMatch(/voz/);
    expect(result.detail).toBe('edge-tts exited with code 1');
  });

  it('explains a restart as an interruption, not an engine failure', () => {
    expect(renderFailureMessage('El render se interrumpió (el servidor se reinició).').message).toMatch(/se interrump/);
  });

  it('has no detail when the engine wrote nothing', () => {
    expect(renderFailureMessage(null).detail).toBeNull();
  });
});
