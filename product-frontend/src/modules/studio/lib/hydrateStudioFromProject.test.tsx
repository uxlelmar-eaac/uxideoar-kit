import { StrictMode, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOpenStudioProject, type OpenedStudioProject } from './hydrateStudioFromProject';

const opened = {
  project: { id: 'p1' },
  composer: {
    scriptText: '',
    scenes: null,
    jobId: null,
    topic: 'Cómo nacen los volcanes',
    styleId: 'explicativo',
    formatId: 'youtube',
  },
} as unknown as OpenedStudioProject;

const setters = () => ({
  setStyleId: vi.fn(),
  setFormatId: vi.fn(),
  setScriptText: vi.fn(),
  setScenes: vi.fn(),
  setJobId: vi.fn(),
  setTopic: vi.fn(),
});

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;

describe('useOpenStudioProject', () => {
  it('hydrates the topic and fires onOpened under StrictMode remounts', async () => {
    const open = vi.fn().mockResolvedValue(opened);
    const s = setters();
    const onOpened = vi.fn();
    renderHook(() => useOpenStudioProject('p1', open, s, onOpened), { wrapper: strict });
    await waitFor(() => expect(s.setTopic).toHaveBeenCalledWith('Cómo nacen los volcanes'));
    expect(onOpened).toHaveBeenCalledTimes(1);
  });

  it('still hydrates when the open callback changes while the open is in flight', async () => {
    const s = setters();
    let resolve: (value: OpenedStudioProject) => void = () => undefined;
    const first = vi.fn(() => new Promise<OpenedStudioProject>(r => (resolve = r)));
    const { rerender } = renderHook(({ open }) => useOpenStudioProject('p1', open, s), {
      initialProps: { open: first },
    });
    const second = vi.fn().mockResolvedValue(opened);
    rerender({ open: second });
    resolve(opened);
    await waitFor(() => expect(s.setTopic).toHaveBeenCalledWith('Cómo nacen los volcanes'));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });
});
