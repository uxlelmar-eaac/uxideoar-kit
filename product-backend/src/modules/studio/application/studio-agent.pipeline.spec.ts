import { runStagesPipeline } from './studio-agent.pipeline';
import type { StyleCard } from '../../styles/domain/style-card';

function cardWithVoiceWait(): StyleCard {
  return {
    id: 'explicativo',
    title: 'Explicativo',
    description: 'test',
    skill: 'explicativo',
    icon: 'pizarra',
    scriptSystemExtra: 'test',
    defaults: {
      preferredFormatId: 'youtube',
      defaultTone: 'didactico',
      defaultLookId: 'plano',
      voiceRecommended: true,
      templateHint: 'explainer-horizontal',
    },
    stages: [
      { name: 'Script', readyKey: 'script.md', phase: 'script' },
      {
        name: 'Voice',
        readyKey: 'narration.wav',
        phase: 'sound',
        waitHint: 'Record or synthesize.',
      },
      { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
    ],
  };
}

describe('runStagesPipeline voice', () => {
  it('waits at narration when waitHint is set and topic is not TTS', async () => {
    const upsertArtifact = jest.fn();
    const markWaiting = jest.fn();
    const stages = jest
      .fn()
      .mockResolvedValueOnce({
        finished: false,
        activeWait: 'Record or synthesize.',
        current: 1,
        stages: [
          { readyKey: 'script.md', done: true, name: 'Script' },
          {
            readyKey: 'narration.wav',
            done: false,
            name: 'Voice',
            waitHint: 'Record or synthesize.',
          },
        ],
        hasActiveJob: false,
      })
      .mockResolvedValue({
        finished: false,
        activeWait: 'Record or synthesize.',
        current: 1,
        stages: [
          { readyKey: 'script.md', done: true, name: 'Script' },
          {
            readyKey: 'narration.wav',
            done: false,
            name: 'Voice',
            waitHint: 'Record or synthesize.',
          },
        ],
        hasActiveJob: false,
      });

    const toolsRun: string[] = [];
    const logs: string[] = [];
    await runStagesPipeline({
      ownerId: 1,
      projectId: 'p1',
      topic: 'sigue',
      card: cardWithVoiceWait(),
      formatId: 'youtube',
      projectTitle: 't',
      projectBrief: null,
      toolsRun,
      logs,
      deps: {
        projects: {
          stages,
          upsertArtifact,
          getArtifactText: jest.fn(),
          getArtifactAssetId: jest.fn(),
        } as never,
        scripts: {} as never,
        renders: {} as never,
        markWaiting,
      },
    });

    expect(markWaiting).toHaveBeenCalled();
    expect(upsertArtifact).not.toHaveBeenCalled();
    expect(toolsRun).not.toContain('synthesize_voice');
  });

  it('creates voice_pending when topic asks for edge-tts during wait', async () => {
    const upsertArtifact = jest.fn();
    const markWaiting = jest.fn();
    const stages = jest
      .fn()
      .mockResolvedValueOnce({
        finished: false,
        activeWait: 'Record or synthesize.',
        current: 1,
        stages: [
          { readyKey: 'script.md', done: true, name: 'Script' },
          {
            readyKey: 'narration.wav',
            done: false,
            name: 'Voice',
            waitHint: 'Record or synthesize.',
          },
        ],
        hasActiveJob: false,
      })
      .mockResolvedValue({
        finished: true,
        activeWait: null,
        current: -1,
        stages: [],
        hasActiveJob: false,
      });

    const toolsRun: string[] = [];
    const logs: string[] = [];
    await runStagesPipeline({
      ownerId: 1,
      projectId: 'p1',
      topic: 'Voz: edge-tts',
      card: cardWithVoiceWait(),
      formatId: 'youtube',
      projectTitle: 't',
      projectBrief: null,
      toolsRun,
      logs,
      deps: {
        projects: {
          stages,
          upsertArtifact,
          getArtifactText: jest.fn().mockResolvedValue('Guion.'),
          getArtifactAssetId: jest.fn().mockResolvedValue(null),
        } as never,
        scripts: {} as never,
        renders: { create: jest.fn() } as never,
        markWaiting,
      },
    });

    expect(upsertArtifact).toHaveBeenCalledWith(
      1,
      'p1',
      expect.objectContaining({
        readyKey: 'narration.wav',
        kind: 'voice_pending',
      }),
    );
    expect(toolsRun).toContain('synthesize_voice');
    expect(markWaiting).not.toHaveBeenCalled();
  });

  it('passes narrationAssetId when enqueueing render', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'job-1' });
    const stages = jest
      .fn()
      .mockResolvedValueOnce({
        finished: false,
        activeWait: null,
        current: 0,
        stages: [
          { readyKey: 'out/final.mp4', done: false, name: 'Video' },
        ],
        hasActiveJob: false,
      })
      .mockResolvedValue({
        finished: false,
        activeWait: null,
        current: 0,
        stages: [
          {
            readyKey: 'out/final.mp4',
            done: false,
            name: 'Video',
            job: { id: 'job-1', status: 'QUEUED', progress: 0, stage: 'queued' },
          },
        ],
        hasActiveJob: true,
      });

    const toolsRun: string[] = [];
    const logs: string[] = [];
    await runStagesPipeline({
      ownerId: 1,
      projectId: 'p1',
      topic: 'go',
      card: {
        ...cardWithVoiceWait(),
        stages: [{ name: 'Video', readyKey: 'out/final.mp4', phase: 'video' }],
      },
      formatId: 'youtube',
      projectTitle: 't',
      projectBrief: null,
      toolsRun,
      logs,
      deps: {
        projects: {
          stages,
          upsertArtifact: jest.fn(),
          getArtifactText: jest.fn(async (_o, _p, key: string) =>
            key === 'scenes.json' ? null : 'Script text.',
          ),
          getArtifactAssetId: jest.fn().mockResolvedValue(42),
        } as never,
        scripts: {} as never,
        renders: { create } as never,
        markWaiting: jest.fn(),
      },
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ narrationAssetId: 42, voiceEnabled: true }),
      expect.anything(),
    );
  });
});
