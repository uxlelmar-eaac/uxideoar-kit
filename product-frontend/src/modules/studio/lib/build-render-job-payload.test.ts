import { describe, expect, it } from 'vitest';
import { buildRenderJobPayload } from './build-render-job-payload';

const base = {
  templateId: 'explainer-horizontal',
  lookId: 'plano' as const,
  scriptText: 'Hola',
  voiceEnabled: true,
  styleId: 'default',
  projectId: 'p1',
  narrationAssetId: 7,
  voiceId: 'es-MX-JorgeNeural' as const,
  musicAssetId: 9,
  scenes: null,
};

describe('buildRenderJobPayload', () => {
  it('sends the quick-mode narration and music when no audio track is linked', () => {
    const payload = buildRenderJobPayload(base);
    expect(payload).toMatchObject({ narrationAssetId: 7, musicAssetId: 9, studioProjectId: 'p1' });
    expect(payload).not.toHaveProperty('audioTrackId');
  });

  it('sends only the audio track when one is linked, leaving voice and music to the server', () => {
    const payload = buildRenderJobPayload({ ...base, audioTrackId: 'at1' });
    expect(payload.audioTrackId).toBe('at1');
    expect(payload.narrationAssetId).toBeUndefined();
    expect(payload.voiceId).toBeUndefined();
    expect(payload.musicAssetId).toBeUndefined();
  });

  it('sends each filled scene with its still and settings', () => {
    const payload = buildRenderJobPayload({
      ...base,
      scenes: [
        { id: 'a', text: ' Uno ', backgroundId: 4, history: [4], durationSeconds: 6, motion: 'panLeft' },
        { id: 'b', text: '  ', backgroundId: null, history: [] },
        { id: 'c', text: 'Dos', backgroundId: null, history: [], textPosition: 'top', transition: 'cut' },
      ],
    });
    expect(payload.scenes).toEqual([
      { text: 'Uno', backgroundId: 4, durationSeconds: 6, motion: 'panLeft' },
      { text: 'Dos', backgroundId: undefined, textPosition: 'top', transition: 'cut' },
    ]);
  });

  it('sends the prompt, the action and the cleaned kind spec of rich scenes', () => {
    const payload = buildRenderJobPayload({
      ...base,
      scenes: [
        {
          id: 'a',
          text: 'Uno',
          backgroundId: null,
          history: [],
          imagePrompt: ' un faro ',
          action: 'gira la luz',
          kind: 'diagram',
          spec: { chart: 'pie', title: '  ', values: [1, 'x', 2], unknown: true },
        },
        { id: 'b', text: 'Dos', backgroundId: null, history: [], kind: 'still', spec: { layout: 'title' } },
      ],
    });
    expect(payload.scenes).toEqual([
      {
        text: 'Uno',
        backgroundId: undefined,
        imagePrompt: 'un faro',
        action: 'gira la luz',
        kind: 'diagram',
        spec: { chart: 'pie', values: [1, 2] },
      },
      { text: 'Dos', backgroundId: undefined },
    ]);
  });
});
