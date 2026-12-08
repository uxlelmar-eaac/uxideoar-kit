import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { RenderVideoLayers } from '../../render/application/render-video-layers';
import type { RenderJobService } from '../../render/application/render-job.service';
import type { AvatarOverlayComposer } from './avatar-overlay.composer';
import { AvatarOverlayService } from './avatar-overlay.service';

jest.mock('../infrastructure/stop-motion.audio', () => ({
  probeVideo: jest.fn(() =>
    Promise.resolve({ width: 360, height: 640, duration: 4, hasAudio: true }),
  ),
}));

const READY = [
  'frontal',
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
];
const actor = { id: 7, role: 'USER' };
const AVATAR = '6b3add1d-b623-4ddc-8804-0a307dad8754';

describe('AvatarOverlayService', () => {
  let dir: string;
  let row: Record<string, unknown> | null;
  let prisma: PrismaService;
  let createOverlay: jest.Mock;
  let compose: jest.Mock;
  let refreshMeta: jest.Mock;
  let service: AvatarOverlayService;
  let approved: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'overlay-'));
    writeFileSync(join(dir, 'video.mp4'), 'base');
    row = null;
    approved = [...READY, 'smile'];
    const save = (data: Record<string, unknown>) => {
      row = {
        ...(row ?? {}),
        ...data,
        id: 'ov-1',
        updatedAt: new Date(),
        failureReason: data.failureReason ?? null,
      };
      return Promise.resolve(row);
    };
    prisma = {
      avatar: {
        findFirst: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(where.id === AVATAR ? { id: AVATAR } : null),
        ),
      },
      avatarOverlay: {
        findUnique: jest.fn(() => Promise.resolve(row)),
        upsert: jest.fn(
          ({
            create,
            update,
          }: {
            create: Record<string, unknown>;
            update: Record<string, unknown>;
          }) => save(row ? update : create),
        ),
        update: jest.fn(({ data }: { data: Record<string, unknown> }) =>
          save(data),
        ),
        create: (createOverlay = jest.fn(
          ({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve(data),
        )),
      },
    } as unknown as PrismaService;
    const renderJobs = {
      findById: jest.fn(() =>
        Promise.resolve({ id: 'job-1', status: 'SUCCEEDED' }),
      ),
    } as unknown as RenderJobService;
    refreshMeta = jest.fn(() => Promise.resolve());
    const files = {
      video: join(dir, 'video.mp4'),
      original: join(dir, 'video.original.mp4'),
      dir,
    };
    compose = jest.fn(() => {
      if (!existsSync(files.original))
        writeFileSync(files.original, readFileSync(files.video));
      writeFileSync(files.video, 'base+avatar');
      return Promise.resolve();
    });
    const composer = {
      filesOf: jest.fn(() => Promise.resolve(files)),
      basePath: jest.fn(() => Promise.resolve(files.video)),
      approvedShots: jest.fn(() =>
        Promise.resolve(new Map(approved.map(slot => [slot, `${slot}.png`]))),
      ),
      compose,
    } as unknown as AvatarOverlayComposer;
    service = new AvatarOverlayService(
      prisma,
      renderJobs,
      { refreshMeta, register: jest.fn() } as unknown as RenderVideoLayers,
      composer,
    );
  });

  const settle = () => new Promise(resolve => setTimeout(resolve, 20));

  it('applies in the background and keeps the original', async () => {
    const view = await service.apply('job-1', actor, {
      avatarId: AVATAR,
      placement: 'pip',
      scale: 9,
      segments: [{ start: 1, end: 2, mode: 'shot', shotSlots: ['smile'] }],
    });
    expect(view).toMatchObject({
      status: 'applying',
      placement: 'pip',
      scale: 2,
    });
    await settle();

    expect(compose).toHaveBeenCalledTimes(1);
    expect(row).toMatchObject({
      status: 'applied',
      outputPath: 'video.avatar.mp4',
    });
    expect(readFileSync(join(dir, 'video.original.mp4'), 'utf8')).toBe('base');
  });

  it('refuses an avatar without its mouths approved', async () => {
    approved = ['frontal'];
    await expect(
      service.apply('job-1', actor, { avatarId: AVATAR }),
    ).rejects.toMatchObject({
      response: { code: 'AVATAR_NOT_READY' },
    });
  });

  it('refuses segments with shots that are not approved', async () => {
    await expect(
      service.apply('job-1', actor, {
        avatarId: AVATAR,
        segments: [{ start: 0, end: 1, mode: 'shot', shotSlots: ['laugh'] }],
      }),
    ).rejects.toMatchObject({ response: { code: 'SHOT_NOT_APPROVED' } });
  });

  it('puts the original back when the layer is removed and does not reapply it', async () => {
    await service.apply('job-1', actor, { avatarId: AVATAR });
    await settle();

    await service.remove('job-1', actor);

    expect(readFileSync(join(dir, 'video.mp4'), 'utf8')).toBe('base');
    expect(existsSync(join(dir, 'video.original.mp4'))).toBe(false);
    expect(refreshMeta).toHaveBeenCalled();
    expect(row).toMatchObject({ status: 'removed' });
    await expect(service.reapply('job-1')).resolves.toBe(false);
  });

  it('records the failure so the editor can show it', async () => {
    compose.mockRejectedValueOnce(new Error('ffmpeg exited with 1'));
    await service.apply('job-1', actor, { avatarId: AVATAR });
    await settle();

    expect(row).toMatchObject({
      status: 'failed',
      failureReason: 'ffmpeg exited with 1',
    });
  });

  it('carries the layer over to a burned-captions re-render as pending', async () => {
    await service.apply('job-1', actor, { avatarId: AVATAR });
    await settle();

    await service.carryOver('job-1', 'job-2');

    const [[{ data }]] = createOverlay.mock.calls as [
      [{ data: Record<string, unknown> }],
    ];
    expect(data).toMatchObject({
      renderJobId: 'job-2',
      status: 'pending',
      avatarId: AVATAR,
    });
  });
});
