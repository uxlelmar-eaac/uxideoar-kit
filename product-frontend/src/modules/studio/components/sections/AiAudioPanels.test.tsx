import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/common/api/ApiError';
import * as audioApi from '../../api/audio.api';
import AiMusicPanel from './AiMusicPanel';
import AiNarrationPanel from './AiNarrationPanel';

vi.mock('../../api/audio.api', async importOriginal => ({
  ...(await importOriginal<typeof audioApi>()),
  listProviderVoices: vi.fn(),
  narrateText: vi.fn(),
  composeMusic: vi.fn(),
  cloneVoice: vi.fn(),
  designVoice: vi.fn(),
}));

const asset = (id: number) => ({
  id,
  kind: 'AUDIO',
  name: `clip-${id}.mp3`,
  mimeType: 'audio/mpeg',
  byteSize: 10,
  createdAt: '2026-11-13T00:00:00Z',
  url: `/backend/assets/${id}/content`,
});

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('AiNarrationPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('narrates the script with the chosen ElevenLabs voice and hands back the asset', async () => {
    vi.mocked(audioApi.listProviderVoices).mockResolvedValue([
      { id: 'v1', name: 'Sara', category: 'premade', previewUrl: null },
      { id: 'v2', name: 'Mi voz', category: 'cloned', previewUrl: null },
    ]);
    vi.mocked(audioApi.narrateText).mockResolvedValue(asset(7));
    const onReady = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<AiNarrationPanel audioOptions={[]} onNarrationReady={onReady} scriptText="Hola" />);

    await screen.findByRole('option', { name: 'Mi voz · Clonada' });
    await user.selectOptions(screen.getByLabelText('Voz de ElevenLabs'), 'v2');
    await user.click(screen.getByRole('button', { name: 'Narrar el guion' }));

    await waitFor(() => expect(onReady).toHaveBeenCalledWith(7));
    expect(audioApi.narrateText).toHaveBeenCalledWith('v2', 'Hola');
  });

  it('points to the connections page when no ElevenLabs key is connected', async () => {
    vi.mocked(audioApi.listProviderVoices).mockRejectedValue(
      new ApiError({ statusCode: 503, error: 'Service Unavailable', message: 'sin clave', requestId: null }),
    );
    renderWithQuery(<AiNarrationPanel audioOptions={[]} onNarrationReady={vi.fn()} scriptText="Hola" />);

    expect(await screen.findByRole('link', { name: 'Conectar ElevenLabs' })).toHaveAttribute('href', '/app/ai');
  });

  it('clones a voice from library audio and selects it', async () => {
    vi.mocked(audioApi.listProviderVoices).mockResolvedValue([
      { id: 'v1', name: 'Sara', category: 'premade', previewUrl: null },
    ]);
    vi.mocked(audioApi.cloneVoice).mockResolvedValue({ voiceId: 'v1' });
    const user = userEvent.setup();
    renderWithQuery(
      <AiNarrationPanel audioOptions={[asset(3)]} onNarrationReady={vi.fn()} scriptText="Hola" />,
    );

    await user.click(screen.getByText('Crear una voz nueva'));
    await user.click(screen.getByRole('radio', { name: 'Clonar desde mis audios' }));
    await user.type(screen.getByLabelText('Nombre de la voz'), 'Mi voz');
    await user.click(screen.getByLabelText('clip-3.mp3'));
    expect(screen.getByRole('button', { name: 'Clonar voz' })).toBeDisabled();
    await user.click(screen.getByLabelText(/clonarla/));
    await user.click(screen.getByRole('button', { name: 'Clonar voz' }));

    await waitFor(() => expect(audioApi.cloneVoice).toHaveBeenCalledWith('Mi voz', [3], true));
  });
});

describe('AiMusicPanel', () => {
  it('generates an instrumental track and uses it as background', async () => {
    vi.mocked(audioApi.composeMusic).mockResolvedValue(asset(9));
    const onReady = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<AiMusicPanel onMusicReady={onReady} />);

    await user.type(screen.getByLabelText('Describe la música'), 'Piano suave');
    await user.click(screen.getByRole('button', { name: 'Generar música' }));

    await waitFor(() => expect(onReady).toHaveBeenCalledWith(9));
    expect(audioApi.composeMusic).toHaveBeenCalledWith({ prompt: 'Piano suave', seconds: 60, instrumental: true });
  });
});
