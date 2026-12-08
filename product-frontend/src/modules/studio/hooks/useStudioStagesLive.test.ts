import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StagesProgress } from '../api/styles.api';
import { useStudioStagesLive } from './useStudioStagesLive';

class MockEventSource {
  static instances: MockEventSource[] = [];
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    MockEventSource.instances.push(this);
  }

  close(): void {
    this.closed = true;
  }

  emit(data: StagesProgress): void {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

const initial: StagesProgress = {
  stages: [],
  current: -1,
  finished: false,
  activeWait: null,
  hasActiveJob: false,
};

describe('useStudioStagesLive', () => {
  afterEach(() => {
    MockEventSource.instances = [];
    vi.unstubAllGlobals();
  });

  it('updates from SSE and closes when finished without active job', () => {
    vi.stubGlobal('EventSource', MockEventSource);

    const { result } = renderHook(() =>
      useStudioStagesLive('proj-1', initial),
    );

    expect(result.current).toEqual(initial);
    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0].url).toBe(
      '/backend/studio/projects/proj-1/stages/events',
    );

    const next: StagesProgress = {
      stages: [
        {
          name: 'Script',
          readyKey: 'script.md',
          phase: 'script',
          done: true,
          status: 'done',
          job: null,
        },
      ],
      current: -1,
      finished: true,
      activeWait: null,
      hasActiveJob: false,
    };

    act(() => {
      MockEventSource.instances[0].emit(next);
    });

    expect(result.current).toEqual(next);
    expect(MockEventSource.instances[0].closed).toBe(true);
  });
});
