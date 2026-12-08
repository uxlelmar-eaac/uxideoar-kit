import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNarrationRecorder } from './useNarrationRecorder';

class FakeRecorder {
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['x'], { type: 'audio/webm' }) });
    this.onstop?.();
  }
}

describe('useNarrationRecorder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('records a File via MediaRecorder', async () => {
    vi.stubGlobal(
      'MediaRecorder',
      Object.assign(FakeRecorder, {
        isTypeSupported: () => true,
      }),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:narration');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
      },
    });

    const { result } = renderHook(() => useNarrationRecorder());
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.state).toBe('recording');
    act(() => {
      result.current.stop();
    });
    expect(result.current.state).toBe('recorded');
    expect(result.current.file?.name).toMatch(/^narration\./);
  });
});
