import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EtapaVozEntrega from './EtapaVozEntrega';

vi.mock('../lib/completeVoiceStage', () => ({
  isNarrationAudioFile: () => true,
  completeVoiceStage: vi.fn(async ({ mode }: { mode: string }) => ({
    messages: [
      {
        id: '1',
        role: 'assistant',
        content: mode === 'edge-tts' ? 'TTS ok' : 'User voice ok',
        createdAt: '2026-11-04T00:00:00Z',
      },
    ],
    toolsRun: mode === 'edge-tts' ? ['synthesize_voice'] : [],
  })),
}));

const waitingProgress = {
  current: 1,
  finished: false,
  hasActiveJob: false,
  activeWait: 'Record or synthesize.',
  stages: [
    {
      name: 'Script',
      readyKey: 'script.md',
      phase: 'script' as const,
      done: true,
      status: 'done' as const,
      job: null,
    },
    {
      name: 'Voice',
      readyKey: 'narration.wav',
      phase: 'sound' as const,
      done: false,
      status: 'waiting' as const,
      job: null,
      waitHint: 'Record or synthesize.',
    },
  ],
};

describe('EtapaVozEntrega', () => {
  it('renders nothing when voice is not waiting', () => {
    const { container } = render(
      <EtapaVozEntrega
        onCompleted={vi.fn()}
        progress={{
          ...waitingProgress,
          current: 0,
          activeWait: null,
          stages: [waitingProgress.stages[0]],
        }}
        projectId="p1"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('confirms edge-tts and notifies parent', async () => {
    const user = userEvent.setup();
    const onCompleted = vi.fn();
    render(
      <EtapaVozEntrega
        onCompleted={onCompleted}
        progress={waitingProgress}
        projectId="p1"
      />,
    );
    expect(screen.getByLabelText('Entrega de tu voz')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar voz sintética' }));
    await waitFor(() => expect(onCompleted).toHaveBeenCalled());
    expect(onCompleted.mock.calls[0][0].messages[0].content).toBe('TTS ok');
  });
});
