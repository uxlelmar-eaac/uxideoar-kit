import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioScene } from '../lib/studioScene';
import { AUTOSAVE_DELAY_MS, AUTOSAVE_RETRY_MS, useScenesAutosave } from './useScenesAutosave';

const upsert = vi.fn();
vi.mock('../api/studio-projects.api', () => ({
  upsertProjectArtifact: (...args: unknown[]) => upsert(...args),
}));

const scene = (id: string, text: string): StudioScene => ({
  id,
  text,
  backgroundId: null,
  history: [],
});

type Props = { scenes: StudioScene[] | null; paused?: boolean; projectId?: string | null };

const mount = (initial: Props) =>
  renderHook(
    ({ scenes, paused = false, projectId = 'p1' }: Props) =>
      useScenesAutosave({ projectId, scenes, paused }),
    { initialProps: initial },
  );

const flush = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('useScenesAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    upsert.mockReset();
    upsert.mockResolvedValue({});
  });
  afterEach(() => vi.useRealTimers());

  it('saves once, a moment after the last edit', async () => {
    const view = mount({ scenes: [scene('a', 'Uno')] });
    expect(view.result.current).toBe('pending');
    view.rerender({ scenes: [scene('a', 'Uno más')] });
    await flush(AUTOSAVE_DELAY_MS - 100);
    expect(upsert).not.toHaveBeenCalled();
    await flush(200);
    expect(upsert).toHaveBeenCalledTimes(1);
    const [projectId, write] = upsert.mock.calls[0];
    expect(projectId).toBe('p1');
    expect(write.readyKey).toBe('scenes.json');
    expect(JSON.parse(write.textContent)[0]).toMatchObject({ id: 'a', text: 'Uno más' });
    expect(view.result.current).toBe('saved');
  });

  it('does not save the same storyboard twice', async () => {
    const view = mount({ scenes: [scene('a', 'Uno')] });
    await flush(AUTOSAVE_DELAY_MS);
    view.rerender({ scenes: [scene('a', 'Uno')] });
    await flush(AUTOSAVE_DELAY_MS);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('waits while paused and skips projects or scripts without scenes', async () => {
    const view = mount({ scenes: [scene('a', 'Uno')], paused: true });
    await flush(AUTOSAVE_DELAY_MS * 2);
    expect(upsert).not.toHaveBeenCalled();
    view.rerender({ scenes: [scene('a', 'Uno')], paused: false });
    await flush(AUTOSAVE_DELAY_MS);
    expect(upsert).toHaveBeenCalledTimes(1);

    mount({ scenes: null });
    mount({ scenes: [scene('b', 'Dos')], projectId: null });
    await flush(AUTOSAVE_DELAY_MS);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('reports errors and retries', async () => {
    upsert.mockRejectedValueOnce(new Error('red'));
    const view = mount({ scenes: [scene('a', 'Uno')] });
    await flush(AUTOSAVE_DELAY_MS);
    expect(view.result.current).toBe('error');
    await flush(AUTOSAVE_RETRY_MS);
    expect(view.result.current).toBe('pending');
    await flush(AUTOSAVE_DELAY_MS);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(view.result.current).toBe('saved');
  });
});
