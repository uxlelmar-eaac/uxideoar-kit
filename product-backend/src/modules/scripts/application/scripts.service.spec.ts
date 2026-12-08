import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ScriptLinksService } from './script-links.service';
import { MAX_VERSIONS, saveScriptSnapshot } from './script-snapshot';
import { ScriptVersionsService } from './script-versions.service';
import { ScriptsService } from './scripts.service';

const NOW = new Date('2026-11-13T00:00:00Z');

const brief = {
  summary: 'Resumen.',
  facts: [
    { id: 'f1', text: 'Hecho uno.', sourceIds: ['s1'], verdict: 'supported' },
    { id: 'f2', text: 'Hecho dos.', sourceIds: [], verdict: 'unsupported' },
  ],
  angles: [{ id: 'a1', hook: 'Gancho', pitch: '' }],
  risks: [],
  engine: 'llm',
  generatedAt: NOW.toISOString(),
};

const blocks = [
  { id: 'b1', kind: 'hook', text: '¿Sabías?', factIds: [] },
  { id: 'b2', kind: 'body', text: 'Hecho uno explicado.', factIds: ['f1'] },
];

function scriptRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sc1',
    ownerId: 1,
    title: 'Ajolotes',
    researchId: 'r1',
    angleId: 'a1',
    factIds: ['f1'],
    tone: 'didactico',
    durationSeconds: 45,
    styleId: null,
    status: 'READY',
    blocks,
    publish: null,
    review: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    research: { id: 'r1', title: 'Ajolotes' },
    _count: { projects: 0 },
    projects: [],
    ...overrides,
  };
}

function dataOf(mock: jest.Mock, call = 0): Record<string, unknown> {
  const [args] = mock.mock.calls[call] as [{ data: Record<string, unknown> }];
  return args.data;
}

describe('ScriptsService', () => {
  const prisma = {
    script: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    scriptVersion: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
    scriptMessage: { findMany: jest.fn() },
    research: { findFirst: jest.fn() },
    studioProject: { update: jest.fn() },
  };
  const projects = {
    upsertArtifact: jest.fn(),
    get: jest.fn(),
    getArtifactText: jest.fn(),
  };
  const research = { linkProject: jest.fn() };
  const service = new ScriptsService(prisma as never, projects as never);
  const versions = new ScriptVersionsService(prisma as never, service);
  const links = new ScriptLinksService(
    prisma as never,
    service,
    projects as never,
    research as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.script.findFirst.mockResolvedValue(scriptRow());
    prisma.script.findMany.mockResolvedValue([]);
    prisma.research.findFirst.mockResolvedValue({
      id: 'r1',
      title: 'Ajolotes',
      question: '¿Por qué?',
      brief,
      chosenAngleId: 'a1',
    });
    prisma.scriptVersion.findMany.mockResolvedValue([]);
  });

  it('answers 404 for scripts of another user', async () => {
    prisma.script.findFirst.mockResolvedValue(null);
    await expect(service.get(2, 'sc1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('closes a draft that died with the server', async () => {
    prisma.script.findMany.mockResolvedValueOnce([
      {
        id: 'sc9',
        blocks: [],
        progress: [
          {
            id: 1,
            label: 'Escribiendo el guion',
            state: 'running',
            detail: null,
            startedAt: NOW.toISOString(),
            endedAt: null,
          },
        ],
      },
    ]);
    await service.get(1, 'sc1');
    const data = dataOf(prisma.script.update);
    expect(data).toMatchObject({ status: 'FAILED' });
    expect(data.progress).toEqual([
      expect.objectContaining({ id: 1, state: 'failed' }),
      expect.objectContaining({ id: 2, label: 'La escritura se detuvo' }),
    ]);
  });

  it('reviews the stored blocks against the research facts on read', async () => {
    const detail = await service.get(1, 'sc1');
    expect(detail.blocks).toHaveLength(2);
    expect(detail.review.wordCount).toBe(4);
    expect(
      detail.review.issues.some(issue => issue.kind === 'missing_cta'),
    ).toBe(true);
  });

  it('starts from a research with its angle and the facts it did not reject', async () => {
    prisma.script.create.mockResolvedValue({ id: 'sc2' });
    await service.create(1, { researchId: 'r1' });
    expect(dataOf(prisma.script.create)).toMatchObject({
      title: 'Ajolotes',
      researchId: 'r1',
      angleId: 'a1',
      factIds: ['f1'],
    });
  });

  it('keeps the previous blocks as a version when asked', async () => {
    await service.update(1, 'sc1', {
      blocks: [{ id: 'b1', kind: 'hook', text: 'Nuevo.', factIds: [] }],
      snapshot: { origin: 'rewrite', label: 'Antes de reescribir' },
    });
    expect(dataOf(prisma.scriptVersion.create)).toMatchObject({
      scriptId: 'sc1',
      origin: 'rewrite',
      blocks,
    });
    expect(dataOf(prisma.script.update)).toMatchObject({ status: 'READY' });
  });

  it('drops versions beyond the limit', async () => {
    prisma.scriptVersion.findMany.mockResolvedValueOnce([{ id: 'old' }]);
    await saveScriptSnapshot(prisma as never, 'sc1', blocks as never, {
      origin: 'manual',
      label: 'V',
    });
    expect(prisma.scriptVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: MAX_VERSIONS }),
    );
    expect(prisma.scriptVersion.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['old'] } },
    });
  });

  it('rejects blocks with a bad shape', async () => {
    await expect(
      service.update(1, 'sc1', { blocks: [{ id: 'b1', kind: 'intro' }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('restores a version after keeping the current text', async () => {
    prisma.scriptVersion.findFirst.mockResolvedValue({
      id: 'v1',
      label: 'Primera',
      blocks: [{ id: 'b1', kind: 'body', text: 'Viejo.', factIds: [] }],
    });
    await versions.restore(1, 'sc1', 'v1');
    expect(dataOf(prisma.scriptVersion.create)).toMatchObject({
      origin: 'restore',
      blocks,
    });
    expect(dataOf(prisma.script.update)).toMatchObject({
      blocks: [{ id: 'b1', kind: 'body', text: 'Viejo.', factIds: [] }],
    });
  });

  it('writes the narration as the project script.md and links its research', async () => {
    await links.linkProject(1, 'sc1', 'p1');
    expect(projects.upsertArtifact).toHaveBeenCalledWith(1, 'p1', {
      readyKey: 'script.md',
      kind: 'markdown',
      textContent: '¿Sabías?\n\nHecho uno explicado.',
    });
    expect(prisma.studioProject.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { scriptId: 'sc1' },
    });
    expect(research.linkProject).toHaveBeenCalledWith(1, 'r1', 'p1');
  });

  it('refuses to link an empty script', async () => {
    prisma.script.findFirst.mockResolvedValue(scriptRow({ blocks: [] }));
    await expect(links.linkProject(1, 'sc1', 'p1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('imports a project script.md split into blocks', async () => {
    projects.get.mockResolvedValue({
      project: { title: 'Video', researchId: null },
    });
    projects.getArtifactText.mockResolvedValue('Gancho.\n\nIdea.\n\nCierre.');
    prisma.script.create.mockResolvedValue({ id: 'sc3' });
    await links.importFromProject(1, 'p1');
    expect(dataOf(prisma.script.create)).toMatchObject({
      title: 'Video',
      status: 'READY',
      projects: { connect: { id: 'p1' } },
      blocks: [{ kind: 'hook' }, { kind: 'body' }, { kind: 'cta' }],
    });
  });
});
