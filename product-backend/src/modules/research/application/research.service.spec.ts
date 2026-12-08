import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ResearchService } from './research.service';

const NOW = new Date('2026-11-13T00:00:00Z');

const brief = {
  summary: 'Resumen.',
  facts: [{ id: 'f1', text: 'Hecho.', sourceIds: ['s1'], verdict: null }],
  angles: [{ id: 'a1', hook: 'Gancho', pitch: 'Por qué.' }],
  risks: [],
  engine: 'extractive',
  generatedAt: NOW.toISOString(),
};

function researchRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    ownerId: 1,
    title: 'Ajolotes',
    question: '¿Por qué importan?',
    status: 'READY',
    brief,
    chosenAngleId: 'a1',
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    _count: { sources: 1, projects: 0 },
    sources: [
      {
        id: 's1',
        researchId: 'r1',
        kind: 'URL',
        url: 'https://a.test',
        title: 'Fuente A',
        text: 'Texto',
        status: 'READY',
        error: null,
        included: true,
        meta: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    projects: [],
    ...overrides,
  };
}

describe('ResearchService', () => {
  const prisma = {
    research: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    studioProject: { update: jest.fn() },
  };
  const projects = {
    upsertArtifact: jest.fn(),
    get: jest.fn(),
    getArtifactText: jest.fn(),
  };
  const recovery = { failStale: jest.fn().mockResolvedValue(0) };
  const service = new ResearchService(
    prisma as never,
    projects as never,
    recovery as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.research.findFirst.mockResolvedValue(researchRow());
  });

  it('answers 404 for research of another user', async () => {
    prisma.research.findFirst.mockResolvedValue(null);
    await expect(service.get(2, 'r1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.research.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'r1', ownerId: 2 } }),
    );
  });

  it('titles a new research with its question', async () => {
    prisma.research.create.mockResolvedValue({ id: 'r1' });
    await service.create(1, {
      question: '¿Qué comen los ajolotes?\nmás detalle',
    });
    expect(prisma.research.create).toHaveBeenCalledWith({
      data: {
        ownerId: 1,
        question: '¿Qué comen los ajolotes?\nmás detalle',
        title: '¿Qué comen los ajolotes?',
      },
    });
  });

  it('rejects an edited brief with the wrong shape', async () => {
    await expect(
      service.update(1, 'r1', { brief: { summary: 1 } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.update(1, 'r1', { brief, chosenAngleId: null });
    expect(prisma.research.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { brief, chosenAngleId: null },
    });
  });

  it('links a project by writing its research.md and remembering the research', async () => {
    await service.linkProject(1, 'r1', 'p1');
    const [ownerId, projectId, artifact] = projects.upsertArtifact.mock
      .calls[0] as [number, string, { readyKey: string; textContent: string }];
    expect([ownerId, projectId, artifact.readyKey]).toEqual([
      1,
      'p1',
      'research.md',
    ]);
    expect(artifact.textContent).toContain('## Ángulo elegido');
    expect(prisma.studioProject.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { researchId: 'r1' },
    });
  });

  it('refuses to link a research that was never run', async () => {
    prisma.research.findFirst.mockResolvedValue(researchRow({ brief: null }));
    await expect(service.linkProject(1, 'r1', 'p1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(projects.upsertArtifact).not.toHaveBeenCalled();
  });

  it('imports a project research.md as a note source', async () => {
    projects.get.mockResolvedValue({
      project: { title: 'Video', brief: null },
    });
    projects.getArtifactText
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('# Brief\nTexto');
    prisma.research.create.mockResolvedValue({ id: 'r2' });
    await service.importFromProject(1, 'p1');
    const [{ data }] = prisma.research.create.mock.calls[0] as [
      {
        data: {
          sources: { create: { kind: string; text: string; status: string } };
          projects: unknown;
        };
      },
    ];
    expect(data.sources.create).toMatchObject({
      kind: 'NOTE',
      text: '# Brief\nTexto',
      status: 'READY',
    });
    expect(data.projects).toEqual({ connect: { id: 'p1' } });
  });
});
