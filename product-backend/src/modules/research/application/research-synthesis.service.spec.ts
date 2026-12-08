import { BadRequestException } from '@nestjs/common';
import {
  isLocalModelUrl,
  ResearchSynthesisService,
} from './research-synthesis.service';

const SOURCE_TEXT =
  'El ajolote es un anfibio endémico del Valle de México que vive en los canales de Xochimilco. ' +
  'Puede regenerar extremidades completas y partes de su corazón sin dejar cicatrices visibles.';

type ResearchUpdateCall = {
  data: { brief?: { engine: string }; status?: string };
};

describe('ResearchSynthesisService', () => {
  const prisma = {
    research: { update: jest.fn() },
    researchSource: { count: jest.fn(), findMany: jest.fn() },
    researchMessage: { findMany: jest.fn(), create: jest.fn() },
  };
  const research = { requireOwned: jest.fn(), get: jest.fn() };
  const sources = { addSearchHits: jest.fn(), fetchPending: jest.fn() };
  const search = { search: jest.fn() };
  const scripts = { completeResearch: jest.fn() };
  const service = new ResearchSynthesisService(
    prisma as never,
    research as never,
    sources as never,
    search as never,
    scripts as never,
  );

  const updates = () =>
    (prisma.research.update.mock.calls as Array<[ResearchUpdateCall]>).map(
      ([call]) => call.data,
    );
  const savedBrief = () => updates().find(data => data.brief)?.brief;
  const lastStatus = () => updates().at(-1)?.status;

  beforeEach(() => {
    jest.clearAllMocks();
    research.requireOwned.mockResolvedValue({
      id: 'r1',
      question: '¿Qué es el ajolote?',
      chosenAngleId: null,
    });
    prisma.researchSource.count.mockResolvedValue(1);
    prisma.researchSource.findMany.mockResolvedValue([
      { id: 's1', title: 'Ajolote', url: 'https://a.test', text: SOURCE_TEXT },
    ]);
    prisma.researchMessage.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'm', createdAt: new Date(), ...data }),
    );
    prisma.researchMessage.findMany.mockResolvedValue([]);
  });

  it('writes an extractive brief when the user has no model', async () => {
    scripts.completeResearch.mockResolvedValue(null);
    await service.run(1, 'r1');
    expect(savedBrief()?.engine).toBe('extractive');
    expect(lastStatus()).toBe('READY');
  });

  it('labels a brief from a model on the user machine as local', async () => {
    scripts.completeResearch.mockResolvedValue({
      text: JSON.stringify({
        summary: 'S',
        facts: [{ text: 'H', sources: [1] }],
        angles: [],
        risks: [],
      }),
      baseUrl: 'http://127.0.0.1:11434/v1',
    });
    await service.run(1, 'r1');
    expect(savedBrief()?.engine).toBe('local-llm');
  });

  it('falls back to extraction when the model answer is not valid JSON', async () => {
    scripts.completeResearch.mockResolvedValue({
      text: 'no json',
      baseUrl: 'https://api.openai.com/v1',
    });
    await service.run(1, 'r1');
    expect(savedBrief()?.engine).toBe('extractive');
  });

  it('searches on its own when the research only has a question', async () => {
    prisma.researchSource.count.mockResolvedValue(0);
    search.search.mockResolvedValue({
      engine: 'local',
      hits: [{ url: 'https://w.test', title: 'W', origin: 'wikipedia' }],
    });
    scripts.completeResearch.mockResolvedValue(null);
    await service.run(1, 'r1');
    expect(search.search).toHaveBeenCalledWith(1, {
      query: '¿Qué es el ajolote?',
      limit: 5,
    });
    expect(sources.addSearchHits).toHaveBeenCalled();
  });

  it('marks the research failed when no source has text', async () => {
    prisma.researchSource.findMany.mockResolvedValue([]);
    await expect(service.run(1, 'r1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(lastStatus()).toBe('FAILED');
  });

  it('answers from the sources with citations and saves both turns', async () => {
    scripts.completeResearch.mockResolvedValue(null);
    const result = await service.ask(1, 'r1', '¿Qué puede regenerar?');
    expect(result.answer.citations).toEqual(['s1']);
    expect(prisma.researchMessage.create).toHaveBeenCalledTimes(2);
  });

  it('knows a local model address', () => {
    expect(isLocalModelUrl('http://localhost:11434/v1')).toBe(true);
    expect(isLocalModelUrl('http://192.168.1.20:8080/v1')).toBe(true);
    expect(isLocalModelUrl('https://api.x.ai/v1')).toBe(false);
  });
});
