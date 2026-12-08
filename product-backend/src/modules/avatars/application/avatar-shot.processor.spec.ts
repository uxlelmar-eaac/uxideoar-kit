import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  AvatarRouteError,
  type AvatarImageRoute,
} from '../domain/avatar-image-route';
import {
  MatteUnavailableError,
  type MatteClient,
} from '../infrastructure/matte.client';
import { writeAvatarFile } from '../infrastructure/avatar-storage';
import type { AvatarRoutes } from './avatar-routes';
import { AvatarShotProcessor } from './avatar-shot.processor';
import { avatarStatusOf } from './avatar-status';

const AV = '11111111-1111-4111-8111-111111111111';
const avatar = {
  id: AV,
  ownerId: 7,
  kind: 'illustrated',
  framing: 'bust',
  description: 'zorra naranja',
  seed: 100,
  anchorShotId: 'anchor',
  styleRefPath: null,
  sourcePaths: [],
};
const shot = (over: Record<string, unknown> = {}) => ({
  id: 'shot-1',
  avatarId: AV,
  group: 'mouth',
  slot: 'mouth_A',
  prompt: 'p',
  provider: null,
  status: 'generating',
  attempts: 1,
  costUsd: null,
  seed: null,
  path: null,
  avatar,
  ...over,
});

type Update = { data: Record<string, unknown> };

const setup = (opts: {
  routes: AvatarImageRoute[];
  scores: number[];
  valid?: boolean;
  current?: Record<string, unknown>;
  matteDown?: boolean;
}) => {
  const updates: Update[] = [];
  const prisma = {
    avatarShot: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === 'anchor'
            ? { id: 'anchor', path: 'frontal.v1.png' }
            : shot(opts.current),
        ),
      ),
      updateMany: jest.fn((args: Update) => {
        updates.push(args);
        return Promise.resolve({ count: 1 });
      }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    avatar: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  } as unknown as PrismaService;
  const routes = {
    forUser: jest.fn().mockResolvedValue(opts.routes),
  } as unknown as AvatarRoutes;
  const scores = [...opts.scores];
  const matte = {
    assertReady: jest.fn(() =>
      opts.matteDown
        ? Promise.reject(
            new MatteUnavailableError(
              'El motor de recorte de fondo no responde en http://127.0.0.1:4410.',
            ),
          )
        : Promise.resolve(),
    ),
    matte: jest.fn((bytes: Buffer) =>
      Promise.resolve({
        png: Buffer.concat([bytes, Buffer.from('-cut')]),
        valid: opts.valid ?? true,
        reasons: [],
        model: 'm',
      }),
    ),
    likeness: jest.fn(() =>
      Promise.resolve({ score: scores.shift() ?? 0.9, method: 'dinov2' }),
    ),
  } as unknown as MatteClient;
  return {
    processor: new AvatarShotProcessor(prisma, routes, matte),
    updates,
    matte,
  };
};

const okRoute = (id: 'gemini' | 'openai', cost: number): AvatarImageRoute => ({
  id,
  acceptsReferences: true,
  supportsSeed: true,
  estimatedCostUsd: cost,
  generate: request =>
    Promise.resolve({
      bytes: Buffer.from(`img-${request.seed}`),
      routeId: id,
      costUsd: cost,
      seed: request.seed,
    }),
});

describe('AvatarShotProcessor', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'avatars-proc-'));
    process.env.AVATARS_STORAGE_DIR = root;
    process.env.AVATAR_LIKENESS_RETRIES = '2';
    await writeAvatarFile(AV, 'frontal.v1.png', Buffer.from('anchor'));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('stores a matted, alike shot for review with its real cost', async () => {
    const { processor, updates } = setup({
      routes: [okRoute('gemini', 0.067)],
      scores: [0.9],
    });
    await processor.process('shot-1');
    expect(updates[0].data).toMatchObject({
      status: 'review',
      path: 'mouth_A.v1.png',
      provider: 'gemini',
      similarity: 0.9,
    });
    expect(String(updates[0].data.costUsd)).toBe('0.067');
    expect((await readFile(join(root, AV, 'mouth_A.v1.png'))).toString()).toBe(
      'img-100-cut',
    );
  });

  it('retries unlike shots and keeps the most alike, adding up the cost', async () => {
    const { processor, updates } = setup({
      routes: [okRoute('openai', 0.05)],
      scores: [0.3, 0.5, 0.4],
    });
    await processor.process('shot-1');
    expect(updates[0].data.similarity).toBe(0.5);
    expect(String(updates[0].data.costUsd)).toBe('0.15');
    expect((updates[0].data.validation as { warning: string }).warning).toMatch(
      /se parece poco/,
    );
  });

  it('fails with the planner explanation when no route works', async () => {
    const quota: AvatarImageRoute = {
      ...okRoute('gemini', 0.067),
      generate: () =>
        Promise.reject(new AvatarRouteError('gemini', 'quota', '429')),
    };
    const { processor, updates } = setup({ routes: [quota], scores: [] });
    await processor.process('shot-1');
    expect(updates[0].data).toMatchObject({ status: 'failed' });
    expect(String(updates[0].data.failureReason)).toMatch(/cuota/);
  });

  it('fails before paying for an image when the cutout engine is down', async () => {
    const generate = jest.fn();
    const { processor, updates, matte } = setup({
      routes: [{ ...okRoute('gemini', 0.067), generate }],
      scores: [],
      matteDown: true,
    });
    await processor.process('shot-1');
    expect(generate).not.toHaveBeenCalled();
    expect((matte.matte as jest.Mock).mock.calls).toHaveLength(0);
    expect(updates[0].data).toMatchObject({ status: 'failed' });
    expect(String(updates[0].data.costUsd)).toBe('0');
    expect(String(updates[0].data.failureReason)).toMatch(/127\.0\.0\.1:4410/);
  });

  it('mattes an uploaded photo without spending', async () => {
    await writeAvatarFile(AV, 'source-1.jpg', Buffer.from('photo'));
    const { processor, updates, matte } = setup({
      routes: [],
      scores: [],
      current: {
        group: 'candidate',
        slot: 'candidate-1',
        provider: 'upload',
        prompt: 'source:source-1.jpg',
      },
    });
    await processor.process('shot-1');
    expect(updates[0].data).toMatchObject({
      status: 'review',
      provider: 'upload',
    });
    expect(
      ((matte.matte as jest.Mock).mock.calls[0] as unknown[])[2],
    ).toBeNull();
  });
});

describe('avatarStatusOf', () => {
  it('is generating while something is queued, ready with the minimum set', () => {
    expect(avatarStatusOf([{ slot: 'smile', status: 'queued' }])).toBe(
      'generating',
    );
    const ready = [
      'frontal',
      'mouth_A',
      'mouth_B',
      'mouth_C',
      'mouth_D',
      'mouth_E',
      'mouth_F',
    ].map(slot => ({
      slot,
      status: 'approved',
    }));
    expect(avatarStatusOf(ready)).toBe('ready');
    expect(avatarStatusOf(ready.slice(1))).toBe('draft');
  });
});
