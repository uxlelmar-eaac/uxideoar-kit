import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudioSubmit } from './useStudioSubmit';

const draftMutate = vi.fn();
const createMutate = vi.fn();

vi.mock('./useRenderJobs', () => ({
  useScriptDraftMutation: () => ({
    mutateAsync: draftMutate,
    isPending: false,
    isSuccess: false,
    isError: false,
    data: undefined,
    error: null,
  }),
  useCreateRenderJobMutation: () => ({
    mutateAsync: createMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

vi.mock('../lib/build-render-job-payload', () => ({
  buildRenderJobPayload: () => ({ templateId: 't' }),
}));

describe('useStudioSubmit research path', () => {
  beforeEach(() => {
    draftMutate.mockReset();
    createMutate.mockReset();
    draftMutate.mockResolvedValue({
      scriptText: 'Guion',
      wordCount: 2,
      estimatedSeconds: 10,
    });
    createMutate.mockResolvedValue({ id: 'job-1' });
  });

  it('calls runResearch before draft when needsResearch', async () => {
    const runResearch = vi.fn().mockResolvedValue({
      markdown: '# Sources\nTema: X\nTexto:\nY',
    });
    const ensureProject = vi.fn().mockResolvedValue({
      id: 'p1',
      styleId: 'noticiero',
    });
    const { result } = renderHook(() =>
      useStudioSubmit({
        styleId: 'noticiero',
        templateId: 'vertical-reel',
        lookId: 'plano',
        voiceEnabled: true,
        narrationAssetId: null,
        voiceId: 'es-MX-DaliaNeural',
        musicAssetId: null,
        tone: 'directo',
        durationSeconds: 45,
        topic: 'https://news.example/a Climate',
        scriptText: '',
        scenes: null,
        ensureProject,
        runResearch,
        refreshAvance: vi.fn(),
        setScriptText: vi.fn(),
        setScenes: vi.fn(),
        setJobId: vi.fn(),
        needsResearch: true,
      }),
    );

    await act(async () => {
      await result.current.handleDraft();
    });

    expect(runResearch).toHaveBeenCalledWith(
      'p1',
      'https://news.example/a Climate',
    );
    expect(draftMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'https://news.example/a Climate',
        research: expect.stringContaining('# Sources'),
      }),
    );
  });

  it('drafts from the research chosen in Guion without researching again', async () => {
    const runResearch = vi.fn();
    const { result } = renderHook(() =>
      useStudioSubmit({
        styleId: 'noticiero',
        templateId: 'vertical-reel',
        lookId: 'plano',
        voiceEnabled: true,
        narrationAssetId: null,
        voiceId: 'es-MX-DaliaNeural',
        musicAssetId: null,
        tone: 'directo',
        durationSeconds: 45,
        topic: 'Agua en CDMX',
        scriptText: '',
        scenes: null,
        ensureProject: vi.fn().mockResolvedValue({ id: 'p1', styleId: 'noticiero' }),
        runResearch,
        refreshAvance: vi.fn(),
        setScriptText: vi.fn(),
        setScenes: vi.fn(),
        setJobId: vi.fn(),
        needsResearch: true,
        researchMarkdown: '# Notas subidas\nDato clave',
      }),
    );

    await act(async () => {
      await result.current.handleDraft();
    });

    expect(runResearch).not.toHaveBeenCalled();
    expect(draftMutate).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'Agua en CDMX', research: '# Notas subidas\nDato clave' }),
    );
  });
});
