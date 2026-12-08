import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/common/api/ApiError';
import { useStudioSubmit } from './useStudioSubmit';
import type { StudioScene } from '../lib/studioScene';

const draftMutate = vi.fn();
const createMutate = vi.fn();
const buildProjectStoryboard = vi.fn();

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

vi.mock('../api/studio-projects.api', () => ({
  buildProjectStoryboard: (...args: unknown[]) => buildProjectStoryboard(...args),
  upsertProjectArtifact: vi.fn(async () => undefined),
}));

const baseOptions = () => ({
  styleId: 'explicativo',
  templateId: 'vertical-reel',
  lookId: 'plano' as const,
  voiceEnabled: false,
  narrationAssetId: null,
  voiceId: 'es-MX-DaliaNeural' as const,
  musicAssetId: null,
  tone: 'didactico' as const,
  durationSeconds: 45,
  topic: 'cómo ahorrar agua',
  scriptText: 'Uno.\n\nDos.',
  scenes: null as StudioScene[] | null,
  ensureProject: vi.fn(async () => ({ id: 'p1' }) as never),
  runResearch: vi.fn(),
  refreshAvance: vi.fn(async () => undefined),
  setScriptText: vi.fn(),
  setScenes: vi.fn(),
  setJobId: vi.fn(),
});

const scene = (patch: Partial<StudioScene>): StudioScene => ({
  id: 's1',
  text: '',
  backgroundId: null,
  history: [],
  ...patch,
});

describe('useStudioSubmit scene images', () => {
  beforeEach(() => {
    draftMutate.mockReset();
    createMutate.mockReset().mockResolvedValue({ id: 'job-1' });
    buildProjectStoryboard.mockReset();
  });

  it('paints the scenes before rendering and sends their stills', async () => {
    buildProjectStoryboard.mockResolvedValue({
      scenes: [
        { text: 'Uno.', backgroundId: 11 },
        { text: 'Dos.', backgroundId: 12 },
      ],
      notice: null,
      generatedCount: 2,
    });
    const options = baseOptions();
    const { result } = renderHook(() => useStudioSubmit(options));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(buildProjectStoryboard).toHaveBeenCalledWith('p1', {
      scriptText: 'Uno.\n\nDos.',
      mode: 'missing',
    });
    expect(options.setScenes).toHaveBeenCalledWith([
      expect.objectContaining({ text: 'Uno.', backgroundId: 11, history: [11] }),
      expect.objectContaining({ text: 'Dos.', backgroundId: 12, history: [12] }),
    ]);
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        scenes: [
          { text: 'Uno.', backgroundId: 11 },
          { text: 'Dos.', backgroundId: 12 },
        ],
      }),
    );
    expect(result.current.notice).toBeNull();
  });

  it('draws the scenes and renders the video in the chosen visual style', async () => {
    buildProjectStoryboard.mockResolvedValue({
      scenes: [{ text: 'Uno.', backgroundId: 11 }],
      notice: null,
      generatedCount: 1,
    });
    const options = { ...baseOptions(), visualStyleId: 'watercolor' as const };
    const { result } = renderHook(() => useStudioSubmit(options));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(buildProjectStoryboard).toHaveBeenCalledWith('p1', {
      scriptText: 'Uno.\n\nDos.',
      mode: 'missing',
      visualStyleId: 'watercolor',
    });
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({ visualStyleId: 'watercolor' }),
    );
  });

  it('leaves the visual style out when there is none', async () => {
    buildProjectStoryboard.mockResolvedValue({
      scenes: [{ text: 'Uno.', backgroundId: 11 }],
      notice: null,
      generatedCount: 1,
    });
    const { result } = renderHook(() => useStudioSubmit({ ...baseOptions(), visualStyleId: null }));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(createMutate.mock.calls[0][0]).not.toHaveProperty('visualStyleId');
  });

  it('renders anyway and explains when there is no image provider', async () => {
    buildProjectStoryboard.mockResolvedValue({
      scenes: [{ text: 'Uno.', backgroundId: null }],
      notice: 'no_image_provider',
      generatedCount: 0,
    });
    const { result } = renderHook(() => useStudioSubmit(baseOptions()));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(createMutate).toHaveBeenCalled();
    expect(result.current.notice).toEqual({ kind: 'scene_images', code: 'no_image_provider' });
  });

  it('keeps stills the user already chose', async () => {
    const options = {
      ...baseOptions(),
      scenes: [scene({ text: 'Uno.', backgroundId: 7, history: [7] })],
    };
    const { result } = renderHook(() => useStudioSubmit(options));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(buildProjectStoryboard).not.toHaveBeenCalled();
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({ scenes: [{ text: 'Uno.', backgroundId: 7 }] }),
    );
  });

  it('paints only the scenes still missing a still', async () => {
    buildProjectStoryboard.mockResolvedValue({
      scenes: [
        { id: 'a', text: 'Uno.', backgroundId: 7, history: [7] },
        { id: 'b', text: 'Dos.', backgroundId: 30, history: [30], durationSeconds: 4 },
      ],
      notice: null,
      generatedCount: 1,
    });
    const options = {
      ...baseOptions(),
      scenes: [
        scene({ id: 'a', text: 'Uno.', backgroundId: 7, history: [7] }),
        scene({ id: 'b', text: 'Dos.', durationSeconds: 4 }),
      ],
    };
    const { result } = renderHook(() => useStudioSubmit(options));

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(buildProjectStoryboard).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({
        mode: 'missing',
        scenes: [
          { text: 'Uno.', backgroundId: 7, id: 'a', history: [7] },
          { text: 'Dos.', backgroundId: null, id: 'b', durationSeconds: 4 },
        ],
      }),
    );
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        scenes: [
          { text: 'Uno.', backgroundId: 7 },
          { text: 'Dos.', backgroundId: 30, durationSeconds: 4 },
        ],
      }),
    );
  });

  it('guides the user to connect a provider when drafting has no AI', async () => {
    draftMutate.mockRejectedValue(
      new ApiError({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Conecta un proveedor',
        details: { code: 'ai_connection_required' },
      }),
    );
    const { result } = renderHook(() =>
      useStudioSubmit({ ...baseOptions(), scriptText: '' }),
    );

    await act(async () => {
      await result.current.handleDraft();
    });

    expect(result.current.notice).toEqual({ kind: 'connect_ai' });
    expect(createMutate).not.toHaveBeenCalled();
  });

  it('says the API key wrote the script when the subscription failed', async () => {
    draftMutate.mockResolvedValue({
      scriptText: 'Uno.',
      wordCount: 1,
      estimatedSeconds: 1,
      tone: 'didactico',
      notice: 'subscription_fallback',
    });
    buildProjectStoryboard.mockResolvedValue({
      scenes: [{ text: 'Uno.', backgroundId: null }],
      notice: 'no_image_provider',
      generatedCount: 0,
    });
    const { result } = renderHook(() =>
      useStudioSubmit({ ...baseOptions(), scriptText: '' }),
    );

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(result.current.notice).toEqual({
      kind: 'script_fallback',
      images: 'no_image_provider',
    });
  });
});
