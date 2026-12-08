import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { StudioProjectService } from '../../studio/application/studio-project.service';
import { StoryboardsService } from './storyboards.service';

const NOW = new Date('2026-11-13T12:00:00Z');

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'sb1',
  ownerId: 1,
  title: 'Mi guion',
  scriptId: 'sc1',
  audioTrackId: null,
  formatId: 'youtube',
  visualStyleId: null,
  lookId: null,
  scenes: [{ id: 'a', text: 'Hola', backgroundId: 5 }],
  createdAt: NOW,
  updatedAt: NOW,
  script: { id: 'sc1', title: 'Mi guion' },
  audioTrack: null,
  _count: { projects: 1 },
  projects: [{ id: 'p1', title: 'Proyecto' }],
  ...overrides,
});

function setup() {
  const prisma = {
    storyboard: {
      findMany: jest.fn().mockResolvedValue([row()]),
      findFirst: jest.fn().mockResolvedValue(row()),
      create: jest.fn().mockResolvedValue(row()),
      update: jest.fn().mockResolvedValue(row()),
      delete: jest.fn(),
    },
    studioProject: {
      findMany: jest.fn().mockResolvedValue([{ id: 'p1' }]),
      update: jest.fn(),
    },
    script: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'sc1',
        title: 'Mi guion',
        blocks: [{ id: 'b1', kind: 'body', text: 'Uno.\n\nDos.' }],
      }),
    },
    audioTrack: { findFirst: jest.fn().mockResolvedValue(null) },
  };
  const projects = {
    get: jest.fn().mockResolvedValue({
      project: {
        id: 'p1',
        title: 'Proyecto',
        scriptId: null,
        audioTrackId: null,
        formatId: 'shorts',
      },
    }),
    getArtifactText: jest.fn().mockResolvedValue(null),
    upsertArtifact: jest.fn(),
  };
  const service = new StoryboardsService(
    prisma as unknown as PrismaService,
    projects as unknown as StudioProjectService,
  );
  return { prisma, projects, service };
}

type CreatedData = { scenes: Array<Record<string, unknown>> } & Record<
  string,
  unknown
>;
const createdData = (prisma: ReturnType<typeof setup>['prisma']): CreatedData =>
  (prisma.storyboard.create.mock.calls[0] as [{ data: CreatedData }])[0].data;

describe('StoryboardsService', () => {
  it('lists with scene and illustration counts', async () => {
    const { service } = setup();
    const [summary] = await service.list(1);
    expect(summary).toMatchObject({
      sceneCount: 1,
      illustratedCount: 1,
      coverUrl: '/backend/assets/5/content',
    });
  });

  it('starts from a script by splitting its narration', async () => {
    const { prisma, service } = setup();
    await service.create(1, { scriptId: 'sc1' });
    const data = createdData(prisma);
    expect(data).toMatchObject({
      ownerId: 1,
      title: 'Mi guion',
      scriptId: 'sc1',
    });
    expect(data.scenes.length).toBeGreaterThan(0);
  });

  it('starts from a project keeping its scenes, format and linking it', async () => {
    const { prisma, projects, service } = setup();
    projects.getArtifactText.mockResolvedValueOnce(
      JSON.stringify([{ text: 'Escena guardada', backgroundId: 9 }]),
    );
    await service.create(1, { projectId: 'p1' });
    const data = createdData(prisma);
    expect(data).toMatchObject({ title: 'Proyecto', formatId: 'shorts' });
    expect(data.scenes[0]).toMatchObject({
      text: 'Escena guardada',
      backgroundId: 9,
    });
    expect(prisma.studioProject.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { storyboardId: 'sb1' },
    });
  });

  it('writes the edited scenes to every linked project', async () => {
    const { projects, service } = setup();
    await service.update(1, 'sb1', {
      scenes: [{ id: 'a', text: 'Cambiado', backgroundId: null }],
    });
    expect(projects.upsertArtifact).toHaveBeenCalledWith(
      1,
      'p1',
      expect.objectContaining({
        readyKey: 'scenes.json',
        textContent: expect.stringContaining('Cambiado') as unknown,
      }),
    );
  });

  it('rejects invalid scenes and empty titles', async () => {
    const { service } = setup();
    await expect(
      service.update(1, 'sb1', { scenes: {} }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.update(1, 'sb1', { title: '  ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('hides storyboards of other users', async () => {
    const { prisma, service } = setup();
    prisma.storyboard.findFirst.mockResolvedValue(null);
    await expect(service.get(2, 'sb1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('brings script text in keeping the image of each scene', async () => {
    const { prisma, service } = setup();
    const scenes = await service.syncScript(1, 'sb1');
    expect(scenes[0]).toMatchObject({ id: 'a', backgroundId: 5 });
    expect(prisma.storyboard.update).toHaveBeenCalled();
  });
});
