import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoStartForm } from './VideoStartForm';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/app/studio/videos',
}));

const videoApi = vi.hoisted(() => ({
  createVideo: vi.fn(),
  updateVideo: vi.fn(),
  listBrandKits: vi.fn(),
}));
vi.mock('../api/videos.api', () => videoApi);

const subtitlesApi = vi.hoisted(() => ({
  putVideoSubtitles: vi.fn(),
  listSubtitleStyles: vi.fn(),
}));
vi.mock('@/modules/subtitles/api/subtitles.api', () => subtitlesApi);

vi.mock('@/modules/script/hooks/useScript', () => ({
  useScriptList: () => ({
    isSuccess: true,
    data: [
      {
        id: 'script-1',
        title: 'Ajolotes',
        research: { id: 'research-1', title: 'Ajolotes de Xochimilco' },
      },
      { id: 'script-2', title: 'Sin fuente', research: null },
    ],
  }),
}));
vi.mock('@/modules/audio/hooks/useAudioTrack', () => ({
  useAudioTrackList: () => ({
    data: [{ id: 'track-1', title: 'Narración ajolotes', script: { id: 'script-1' } }],
  }),
}));
vi.mock('@/modules/voices/hooks/useNarrationVoices', () => ({
  useNarrationVoices: () => ({
    options: [{ value: 'voice-1', label: 'Voz uno' }],
    labelOf: () => '',
  }),
}));
vi.mock('@/modules/avatars/hooks/useAvatars', () => ({
  useAvatarList: () => ({
    data: [
      { id: 'avatar-1', name: 'Ajolotito', status: 'ready' },
      { id: 'avatar-2', name: 'A medias', status: 'generating' },
    ],
  }),
}));
vi.mock('@/modules/creative/hooks/useCreative', () => ({
  usePresenters: () => ({ data: [{ id: 'presenter-1', name: 'Lucia' }] }),
}));
vi.mock('@/modules/storyboard/hooks/useStoryboard', () => ({
  useStoryboardList: () => ({
    data: [
      {
        id: 'board-1',
        title: 'Escenas del ajolote',
        script: { id: 'script-1', title: 'Ajolotes' },
        audioTrack: { id: 'track-1', title: 'Narración ajolotes' },
      },
    ],
  }),
}));
vi.mock('@/modules/studio/api/studio-projects.api', () => ({
  listStudioProjects: vi.fn().mockResolvedValue([{ id: 'project-1', title: 'Proyecto ajolote' }]),
}));

const renderForm = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <VideoStartForm />
    </QueryClientProvider>,
  );

describe('VideoStartForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    videoApi.listBrandKits.mockResolvedValue([{ id: 'kit-1', name: 'Marca azul' }]);
    subtitlesApi.listSubtitleStyles.mockResolvedValue([{ id: 'style-1', name: 'Karaoke' }]);
    videoApi.createVideo.mockResolvedValue({ id: 'video-1', project: null });
    videoApi.updateVideo.mockResolvedValue({ id: 'video-1', project: null });
    subtitlesApi.putVideoSubtitles.mockResolvedValue({});
  });

  it('asks for a script before creating', async () => {
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: 'Crear video' }));
    expect(screen.getByText(/Elige un guion, o un proyecto/)).toBeInTheDocument();
    expect(videoApi.createVideo).not.toHaveBeenCalled();
  });

  it('creates from a script alone without extra calls, as before', async () => {
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Guion'), 'script-1');
    expect(screen.getByText(/Ajolotes de Xochimilco/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Crear video' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(videoApi.createVideo).toHaveBeenCalledWith({ scriptId: 'script-1' });
    expect(videoApi.updateVideo).not.toHaveBeenCalled();
    expect(subtitlesApi.putVideoSubtitles).not.toHaveBeenCalled();
  });

  it('warns when the script has no research, without blocking', async () => {
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Guion'), 'script-2');
    expect(screen.getByText(/no viene de una investigaci/)).toBeInTheDocument();
  });

  it('links every picked tool to the new video', async () => {
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Guion'), 'script-1');
    await userEvent.selectOptions(screen.getByLabelText('Voz automática'), 'voice-1');
    await screen.findByRole('option', { name: 'De un proyecto: Proyecto ajolote' });
    await userEvent.selectOptions(screen.getByLabelText('Escenas'), 'project:project-1');
    await screen.findByRole('option', { name: 'Marca azul' });
    await userEvent.selectOptions(screen.getByLabelText('Kit de marca'), 'kit-1');
    await screen.findByRole('option', { name: 'Karaoke' });
    await userEvent.selectOptions(screen.getByLabelText('Estilo de subtítulos'), 'style-1');
    await userEvent.selectOptions(screen.getByLabelText('Look de la imagen'), 'mono');
    await userEvent.selectOptions(screen.getByLabelText('Avatar'), 'avatar-1');
    await userEvent.selectOptions(screen.getByLabelText('Presentador'), 'presenter-1');
    await userEvent.click(screen.getByRole('button', { name: 'Crear video' }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(videoApi.createVideo).toHaveBeenCalledWith({
      scriptId: 'script-1',
      projectId: 'project-1',
    });
    expect(videoApi.updateVideo).toHaveBeenCalledWith('video-1', {
      brandKitId: 'kit-1',
      presenterId: 'presenter-1',
      avatarId: 'avatar-1',
      lookId: 'mono',
      voiceId: 'voice-1',
    });
    expect(subtitlesApi.putVideoSubtitles).toHaveBeenCalledWith('video-1', { styleId: 'style-1' });
  });

  it('offers only avatars that are ready', () => {
    renderForm();
    expect(screen.getByRole('option', { name: 'Ajolotito' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'A medias' })).not.toBeInTheDocument();
  });

  it('drops the automatic voice when an audio track is picked', async () => {
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Guion'), 'script-1');
    await userEvent.selectOptions(screen.getByLabelText('Voz y música'), 'track-1');
    expect(screen.queryByLabelText('Voz automática')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Crear video' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(videoApi.createVideo).toHaveBeenCalledWith({
      scriptId: 'script-1',
      audioTrackId: 'track-1',
    });
  });

  it('takes scenes made in the Escenas section, with their script and track', async () => {
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Escenas'), 'storyboard:board-1');
    expect(screen.getByLabelText('Guion')).toHaveValue('script-1');
    await userEvent.click(screen.getByRole('button', { name: 'Crear video' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(videoApi.createVideo).toHaveBeenCalledWith({
      scriptId: 'script-1',
      audioTrackId: 'track-1',
    });
    expect(videoApi.updateVideo).toHaveBeenCalledWith('video-1', { storyboardId: 'board-1' });
  });
});
