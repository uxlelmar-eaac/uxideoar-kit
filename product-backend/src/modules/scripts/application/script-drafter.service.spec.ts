import { BadGatewayException } from '@nestjs/common';
import {
  parseProgress,
  type ProgressStep,
} from '../../research/domain/research-progress';
import type { EngineAttemptObserver } from '../../render/application/script-draft.service';
import { ScriptDrafterService } from './script-drafter.service';

const brief = {
  summary: 'Resumen.',
  facts: [
    { id: 'f1', text: 'Regenera el corazón.', sourceIds: [], verdict: null },
    { id: 'f2', text: 'Vive en Xochimilco.', sourceIds: [], verdict: null },
  ],
  angles: [{ id: 'a1', hook: 'Un corazón nuevo', pitch: '' }],
  risks: ['No exagerar.'],
  engine: 'llm',
  generatedAt: '2026-11-13T00:00:00.000Z',
};

const row = {
  id: 'sc1',
  ownerId: 1,
  title: 'Ajolotes',
  researchId: 'r1',
  angleId: 'a1',
  factIds: ['f1'],
  tone: 'cercano',
  durationSeconds: 45,
  styleId: null,
  blocks: [{ id: 'b1', kind: 'body', text: 'Viejo.', factIds: [] }],
};

const MODEL_ANSWER = JSON.stringify({
  blocks: [
    { kind: 'hook', text: '¿Sabías?', facts: [] },
    { kind: 'body', text: 'Regenera su corazón.', facts: [1] },
    { kind: 'cta', text: 'Sígueme.', facts: [] },
  ],
});

describe('ScriptDrafterService.draft', () => {
  const saved: ProgressStep[][] = [];
  const prisma = {
    script: {
      update: jest.fn(({ data }: { data: { progress?: unknown } }) => {
        if (data.progress !== undefined)
          saved.push(parseProgress(data.progress));
        return Promise.resolve({});
      }),
    },
    scriptVersion: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn(),
    },
  };
  const scripts = {
    requireOwned: jest.fn().mockResolvedValue(row),
    researchOf: jest.fn().mockResolvedValue({ question: '¿Por qué?' }),
    briefOf: jest.fn().mockResolvedValue(brief),
    get: jest.fn().mockResolvedValue({ id: 'sc1' }),
  };
  const engine = { complete: jest.fn() };
  const styles = { scriptExtraFor: jest.fn() };
  const service = new ScriptDrafterService(
    prisma as never,
    scripts as never,
    engine as never,
    styles as never,
  );

  beforeEach(() => {
    saved.length = 0;
    jest.clearAllMocks();
  });

  it('logs each step of the draft for the polling workshop', async () => {
    engine.complete.mockImplementation(
      (_prompt: unknown, _actor: unknown, observer: EngineAttemptObserver) => {
        observer.attempt('gpt-test', 'https://api.openai.com/v1');
        return Promise.resolve({ text: MODEL_ANSWER, notice: null });
      },
    );
    await service.draft(1, 'sc1');
    const steps = saved.at(-1) ?? [];
    expect(steps.map(step => step.label)).toEqual([
      'Leyendo la investigación «¿Por qué?»',
      'Plan: tono cercano, 45 s (unas 113 palabras)',
      'Escribiendo el guion con gpt-test (openai.com)',
      'Armando 3 bloques',
      expect.stringContaining(' s de 45 s, '),
      'Guardando el texto anterior como versión',
      'Guion listo',
    ]);
    expect(steps[0].detail).toContain('1 de 2 hechos elegidos');
    expect(steps[2]).toMatchObject({ state: 'done' });
    expect(steps[3].detail).toBe(
      'Gancho, Desarrollo, Cierre · 1 de 1 hechos citados',
    );
  });

  it('marks the engine step failed and records why it stopped', async () => {
    engine.complete.mockImplementation(
      (_prompt: unknown, _actor: unknown, observer: EngineAttemptObserver) => {
        observer.attempt('gpt-test', 'http://localhost:11434/v1');
        observer.failed('timeout');
        return Promise.reject(new BadGatewayException('timeout'));
      },
    );
    await expect(service.draft(1, 'sc1')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    const steps = saved.at(-1) ?? [];
    expect(steps.at(-2)).toMatchObject({
      label: 'Escribiendo el guion con gpt-test (modelo local)',
      state: 'failed',
      detail: 'timeout',
    });
    expect(steps.at(-1)).toMatchObject({
      label: 'La escritura se detuvo',
      detail: 'timeout',
    });
    expect(prisma.script.update).toHaveBeenLastCalledWith({
      where: { id: 'sc1' },
      data: { status: 'READY', lastError: 'timeout' },
    });
  });
});
