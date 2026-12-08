import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AvatarsService } from './avatars.service';

const ID = '11111111-1111-4111-8111-111111111111';
const now = new Date('2026-11-19T12:00:00Z');
const row = (over: Record<string, unknown> = {}) => ({
  id: ID,
  ownerId: 7,
  name: 'Luna',
  kind: 'mascot',
  framing: 'bust',
  description: 'Una zorra naranja',
  stylePreset: null,
  styleRefPath: null,
  stylePrompt: null,
  styleFromBrand: false,
  seed: null,
  anchorSlot: 'frontal',
  anchorShotId: null,
  templateId: 'default',
  sourcePaths: [],
  projectId: null,
  consentAt: null,
  status: 'draft',
  archivedAt: null,
  folderId: null,
  createdAt: now,
  updatedAt: now,
  ...over,
});

type Call = { data: Record<string, unknown>; where: Record<string, unknown> };
const argOf = (fn: jest.Mock, index = 0): Call =>
  (fn.mock.calls[index] as [Call])[0];

const make = (owned = true) => {
  const avatar = {
    findMany: jest.fn().mockResolvedValue([{ ...row(), shots: [] }]),
    findFirst: jest.fn().mockResolvedValue(owned ? row() : null),
    create: jest
      .fn()
      .mockImplementation(({ data }: Call) => Promise.resolve(row(data))),
    update: jest.fn().mockResolvedValue(row()),
    delete: jest.fn().mockResolvedValue(row()),
  };
  const avatarShot = {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
    createMany: jest.fn(),
  };
  const studioProject = { findFirst: jest.fn().mockResolvedValue(null) };
  const libraryFolder = { findFirst: jest.fn().mockResolvedValue(null) };
  const prisma = {
    avatar,
    avatarShot,
    studioProject,
    libraryFolder,
    $transaction: jest.fn(ops => Promise.all(ops)),
  };
  return { service: new AvatarsService(prisma as never), avatar };
};

describe('AvatarsService', () => {
  it('creates with defaults and refuses a bad description', async () => {
    const { service, avatar } = make();
    const created = await service.create(7, {
      name: ' Luna ',
      description: 'Una zorra naranja',
      kind: 'mascot',
    });
    expect(created.name).toBe('Luna');
    expect(argOf(avatar.create, 0).data).toMatchObject({
      ownerId: 7,
      framing: 'bust',
      anchorSlot: 'frontal',
      templateId: 'default',
    });
    await expect(
      service.create(7, { name: 'x', description: 'no' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses a project that is not the user's", async () => {
    const { service } = make();
    await expect(
      service.create(7, {
        name: 'Luna',
        description: 'Una zorra',
        projectId: 'p-ajeno',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('archives and restores', async () => {
    const { service, avatar } = make();
    await service.update(7, ID, { archived: true });
    expect(argOf(avatar.update, 0).data.archivedAt).toBeInstanceOf(Date);
    await service.update(7, ID, { archived: false });
    expect(argOf(avatar.update, 1).data.archivedAt).toBeNull();
  });

  it('lists archived ones only when asked', async () => {
    const { service, avatar } = make();
    await service.list(7, true);
    expect(argOf(avatar.findMany, 0).where).toEqual({
      ownerId: 7,
      archivedAt: { not: null },
    });
  });

  it("hides another user's avatar", async () => {
    const { service } = make(false);
    await expect(service.get(7, ID)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(7, ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
