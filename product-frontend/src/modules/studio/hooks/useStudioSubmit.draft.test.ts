import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStudioSubmit } from './useStudioSubmit';

const persist = vi.fn().mockResolvedValue(undefined);
vi.mock('../lib/persistStudioScriptArtifacts', () => ({
  persistStudioScriptArtifacts: (...args: unknown[]) => persist(...args),
}));
vi.mock('./useRenderJobs', () => ({
  useScriptDraftMutation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({ scriptText: 'Gancho corto.\n\nCierre con la web.', wordCount: 5, estimatedSeconds: 3 }),
    isPending: false,
  }),
  useCreateRenderJobMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe('useStudioSubmit · new draft', () => {
  it('replaces the saved scenes with the new script, one scene per paragraph', async () => {
    const { result } = renderHook(() =>
      useStudioSubmit({
        styleId: 'reel',
        templateId: 'vertical-reel',
        lookId: 'plano',
        voiceEnabled: true,
        narrationAssetId: null,
        voiceId: 'es-MX-DaliaNeural',
        musicAssetId: null,
        tone: 'cercano',
        durationSeconds: 10,
        topic: 'Promo',
        scriptText: 'Guion viejo',
        scenes: null,
        ensureProject: vi.fn().mockResolvedValue({ id: 'p1', styleId: 'reel' }),
        runResearch: vi.fn(),
        refreshAvance: vi.fn(),
        setScriptText: vi.fn(),
        setScenes: vi.fn(),
        setJobId: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleDraft();
    });

    const [, written] = persist.mock.calls[0] as [string, { scenes: { text: string }[] }];
    expect(written.scenes.map((scene) => scene.text)).toEqual(['Gancho corto.', 'Cierre con la web.']);
  });
});
