import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { RENDER_JOB_STATUS } from '../domain/render-job.type';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobService, type RenderActor } from './render-job.service';

const owner: RenderActor = { id: 7, role: 'CLIENT' };
const root: RenderActor = { id: 1, role: 'ROOT' };

const job = {
  id: 'job-1',
  organizationId: null,
  scenes: null,
  ownerId: 7,
  status: RENDER_JOB_STATUS.QUEUED,
  source: {
    templateId: 'explainer-horizontal',
    scriptText: 'A script.',
    voiceEnabled: false,
  },
  artifacts: [],
  failureReason: null,
  progress: 0,
  stage: 'queued',
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

const buildRepository = (): RenderJobRepository =>
  ({
    create: jest.fn(),
    countOpen: jest.fn(async () => 0),
    findById: jest.fn(),
    listRecent: jest.fn(),
    markCancelled: jest.fn(),
  }) as unknown as RenderJobRepository;

const buildRegistry = () => ({
  abort: jest.fn(),
  begin: jest.fn(),
  end: jest.fn(),
});

describe('RenderJobService', () => {
  let repository: ReturnType<typeof buildRepository>;
  let registry: ReturnType<typeof buildRegistry>;
  let service: RenderJobService;

  beforeEach(() => {
    repository = buildRepository();
    registry = buildRegistry();
    service = new RenderJobService(repository, registry as never);
  });

  describe('create', () => {
    it('persists the job already queued, owned by whoever asked', async () => {
      (repository.create as jest.Mock).mockImplementation(
        async created => created,
      );

      const created = await service.create(
        {
          organizationId: null,
          templateId: 'explainer-horizontal',
          scriptText: 'A script.',
          voiceEnabled: true,
          musicAssetId: null,
        },
        owner,
      );

      expect(created.status).toBe(RENDER_JOB_STATUS.QUEUED);
      expect(created.source.animation).toEqual({ mode: 'local', providerId: null, intensity: 'media' });
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.source.voiceEnabled).toBe(true);
      expect(repository.create).toHaveBeenCalledTimes(1);
      // El dueño sale de la sesión, nunca del cuerpo de la petición.
      expect((repository.create as jest.Mock).mock.calls[0][1]).toBe(7);
    });

    it('turns a domain rule violation into a 400 with the rule code', async () => {
      await expect(
        service.create(
          {
            organizationId: null,
            templateId: 'explainer-horizontal',
            scriptText: '   ',
            voiceEnabled: false,
            musicAssetId: null,
          },
          owner,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.create(
          {
            organizationId: null,
            templateId: 'explainer-horizontal',
            scriptText: '   ',
            voiceEnabled: false,
            musicAssetId: null,
          },
          owner,
        ),
      ).rejects.toMatchObject({ response: { code: 'EMPTY_SCRIPT' } });

      expect(repository.create).not.toHaveBeenCalled();
    });

    it('does not swallow unexpected repository failures', async () => {
      (repository.create as jest.Mock).mockRejectedValue(
        new Error('connection lost'),
      );

      await expect(
        service.create(
          {
            organizationId: null,
            templateId: 'explainer-horizontal',
            scriptText: 'A script.',
            voiceEnabled: false,
            musicAssetId: null,
          },
          owner,
        ),
      ).rejects.toThrow('connection lost');
    });
  });

  describe('scenes', () => {
    it('derives the scenes from the script when the client sends none', async () => {
      (repository.create as jest.Mock).mockImplementation(
        async created => created,
      );

      const created = await service.create(
        {
          organizationId: null,
          templateId: 'explainer-horizontal',
          scriptText: 'Uno.\n\nDos.',
          voiceEnabled: false,
          musicAssetId: null,
        },
        owner,
      );

      expect(created.scenes?.map(scene => scene.text)).toEqual([
        'Uno.',
        'Dos.',
      ]);
    });

    it('keeps the scenes the client proposes, renumbered from zero', async () => {
      (repository.create as jest.Mock).mockImplementation(
        async created => created,
      );

      const created = await service.create(
        {
          organizationId: null,
          templateId: 'explainer-horizontal',
          scriptText: 'Texto del guion.',
          voiceEnabled: false,
          musicAssetId: null,
          scenes: [{ text: 'A' }, { text: 'B', backgroundId: 5 }],
        },
        owner,
      );

      expect(created.scenes).toEqual([
        { index: 0, text: 'A', backgroundId: null },
        { index: 1, text: 'B', backgroundId: 5 },
      ]);
    });

    it('turns an empty scene into a 400 with its code', async () => {
      await expect(
        service.create(
          {
            organizationId: null,
            templateId: 'explainer-horizontal',
            scriptText: 'Texto.',
            voiceEnabled: false,
            musicAssetId: null,
            scenes: [{ text: '  ' }],
          },
          owner,
        ),
      ).rejects.toMatchObject({ response: { code: 'scene_empty' } });
    });
  });

  describe('list', () => {
    it('clamps the page size between 1 and 50', async () => {
      (repository.listRecent as jest.Mock).mockResolvedValue({
        jobs: [],
        nextCursor: null,
      });

      await service.list({ limit: 500 }, owner);
      expect(repository.listRecent).toHaveBeenLastCalledWith({
        limit: 50,
        cursor: undefined,
        ownerScope: 7,
      });

      await service.list({ limit: 0 }, owner);
      expect(repository.listRecent).toHaveBeenLastCalledWith({
        limit: 1,
        cursor: undefined,
        ownerScope: 7,
      });
    });

    it('defaults to twenty items when no limit is asked', async () => {
      (repository.listRecent as jest.Mock).mockResolvedValue({
        jobs: [],
        nextCursor: null,
      });

      await service.list({}, owner);

      expect(repository.listRecent).toHaveBeenCalledWith({
        limit: 20,
        cursor: undefined,
        ownerScope: 7,
      });
    });

    it('passes the cursor through untouched', async () => {
      (repository.listRecent as jest.Mock).mockResolvedValue({
        jobs: [job],
        nextCursor: 'cursor-2',
      });

      const page = await service.list({ limit: 5, cursor: 'cursor-1' }, owner);

      expect(page.nextCursor).toBe('cursor-2');
      expect(page.jobs).toHaveLength(1);
      expect(repository.listRecent).toHaveBeenCalledWith({
        limit: 5,
        cursor: 'cursor-1',
        ownerScope: 7,
      });
    });

    it('does not narrow the catalog for ROOT', async () => {
      (repository.listRecent as jest.Mock).mockResolvedValue({
        jobs: [],
        nextCursor: null,
      });

      await service.list({}, root);

      expect(repository.listRecent).toHaveBeenCalledWith({
        limit: 20,
        cursor: undefined,
        ownerScope: undefined,
      });
    });
  });

  describe('findById', () => {
    it('returns the stored job', async () => {
      (repository.findById as jest.Mock).mockResolvedValue(job);
      await expect(service.findById('job-1', owner)).resolves.toEqual(job);
      expect(repository.findById).toHaveBeenCalledWith('job-1', 7);
    });

    it('throws 404 when the job does not exist', async () => {
      (repository.findById as jest.Mock).mockResolvedValue(null);
      await expect(service.findById('missing', owner)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('reads any job when the actor is ROOT', async () => {
      (repository.findById as jest.Mock).mockResolvedValue(job);
      await service.findById('job-1', root);
      expect(repository.findById).toHaveBeenCalledWith('job-1', undefined);
    });

    it('reads a job from another owner as not found', async () => {
      // El repositorio filtra por dueño: para un intruso la fila no existe.
      (repository.findById as jest.Mock).mockResolvedValue(null);
      await expect(
        service.findById('job-1', { id: 99, role: 'CLIENT' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('cancel', () => {
    it('marks a queued job cancelled and returns the refreshed row', async () => {
      const cancelled = { ...job, status: RENDER_JOB_STATUS.CANCELLED };
      (repository.findById as jest.Mock)
        .mockResolvedValueOnce(job)
        .mockResolvedValueOnce(cancelled);
      (repository.markCancelled as jest.Mock).mockResolvedValue(true);

      await expect(service.cancel('job-1', owner)).resolves.toEqual(cancelled);
      expect(repository.markCancelled).toHaveBeenCalledWith('job-1');
      expect(registry.abort).toHaveBeenCalledWith('job-1');
    });

    it('rejects when the job is already terminal', async () => {
      (repository.findById as jest.Mock).mockResolvedValue({
        ...job,
        status: RENDER_JOB_STATUS.SUCCEEDED,
      });

      await expect(service.cancel('job-1', owner)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.markCancelled).not.toHaveBeenCalled();
    });

    it('rejects when compare-and-set loses the race', async () => {
      (repository.findById as jest.Mock).mockResolvedValue(job);
      (repository.markCancelled as jest.Mock).mockResolvedValue(false);

      await expect(service.cancel('job-1', owner)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
