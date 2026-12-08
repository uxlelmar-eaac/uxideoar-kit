import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Avatar } from '../api/avatars.api';
import type { RenderJob } from '@/modules/studio/api/render-jobs.api';
import { AvatarOverlayEditor } from './AvatarOverlayEditor';

const avatars = vi.hoisted(() => ({
  listAvatars: vi.fn(),
  avatarShotUrl: (id: string, shot: string) => `/backend/avatars/${id}/shots/${shot}/image`,
}));
vi.mock('../api/avatars.api', () => avatars);

const overlay = vi.hoisted(() => ({
  getAvatarOverlay: vi.fn(),
  getMouthTrack: vi.fn(),
  applyAvatarOverlay: vi.fn(),
  removeAvatarOverlay: vi.fn(),
  overlayOriginalUrl: (id: string) => `/backend/render-jobs/${id}/avatar-overlay/original`,
}));
vi.mock('../api/avatarOverlay.api', () => overlay);

const SLOTS = [
  'frontal',
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
  'smile',
];
const ana = {
  id: 'a1',
  name: 'Ana',
  ready: true,
  shots: SLOTS.map(slot => ({
    id: `s-${slot}`,
    slot,
    label: slot,
    status: 'approved',
    hasImage: true,
    updatedAt: '1',
  })),
} as unknown as Avatar;
const job = {
  id: 'job-1',
  status: 'SUCCEEDED',
  source: { templateId: 'vertical-reel' },
} as unknown as RenderJob;

const renderEditor = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AvatarOverlayEditor job={job} onDone={vi.fn()} onError={vi.fn()} />
    </QueryClientProvider>,
  );

describe('AvatarOverlayEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    overlay.getAvatarOverlay.mockResolvedValue(null);
    overlay.getMouthTrack.mockResolvedValue({
      fps: 12,
      duration: 4,
      source: 'energy',
      visemes: Array(48).fill('C'),
      peaks: Array(48).fill(0.5),
    });
  });

  it('sends people to create an avatar when none is ready', async () => {
    avatars.listAvatars.mockResolvedValue([{ ...ana, ready: false }]);
    renderEditor();

    expect(await screen.findByText(/no tienes avatares listos/i)).toBeInTheDocument();
  });

  it('previews the avatar and applies it with a shot segment', async () => {
    avatars.listAvatars.mockResolvedValue([ana]);
    overlay.applyAvatarOverlay.mockResolvedValue({
      id: 'o1',
      status: 'applying',
      hasOriginal: true,
      segments: [],
      placement: 'pip',
      scale: 1,
      jitter: true,
    });
    renderEditor();

    await screen.findByLabelText(/vista previa del avatar/i);
    await userEvent.click(screen.getByRole('radio', { name: 'Recuadro' }));
    await userEvent.click(screen.getByRole('button', { name: /tramo en el cursor/i }));
    await userEvent.click(screen.getByRole('button', { name: /aplicar al video/i }));

    await waitFor(() => expect(overlay.applyAvatarOverlay).toHaveBeenCalled());
    expect(overlay.applyAvatarOverlay).toHaveBeenCalledWith('job-1', {
      avatarId: 'a1',
      placement: 'pip',
      scale: 1,
      jitter: true,
      segments: [{ start: 0, end: 2, mode: 'shot', shotSlots: ['frontal'] }],
    });
  });
});
