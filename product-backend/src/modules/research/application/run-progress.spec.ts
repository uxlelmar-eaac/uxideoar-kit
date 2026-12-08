import { parseProgress, shortSourceName } from '../domain/research-progress';
import { RunProgress } from './run-progress';

describe('RunProgress', () => {
  const saved: unknown[] = [];
  const prisma = {
    research: {
      update: jest.fn(({ data }: { data: { progress: unknown } }) => {
        saved.push(data.progress);
        return Promise.resolve({});
      }),
    },
  };

  beforeEach(() => {
    saved.length = 0;
    jest.clearAllMocks();
  });

  it('saves every step change in order for the polling workshop', async () => {
    const progress = RunProgress.forResearch(prisma as never, 'r1');
    const reading = progress.step('Leyendo a.test');
    progress.note('Usando tus 2 fuentes');
    reading.done('1.200 caracteres');
    await progress.flush();

    const last = parseProgress(saved.at(-1));
    expect(
      last.map(step => [step.id, step.label, step.state, step.detail]),
    ).toEqual([
      [1, 'Leyendo a.test', 'done', '1.200 caracteres'],
      [2, 'Usando tus 2 fuentes', 'info', null],
    ]);
    expect(last[0].endedAt).not.toBeNull();
    expect(prisma.research.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'r1' } }),
    );
  });

  it('finishes a step only once', async () => {
    const progress = RunProgress.forResearch(prisma as never, 'r1');
    const writing = progress.step('Escribiendo el brief');
    writing.fail('timeout');
    writing.done();
    await progress.flush();
    expect(parseProgress(saved.at(-1))[0]).toMatchObject({
      state: 'failed',
      detail: 'timeout',
    });
  });

  it('keeps running when a progress write fails', async () => {
    prisma.research.update.mockRejectedValueOnce(new Error('down'));
    const progress = RunProgress.forResearch(prisma as never, 'r1');
    progress.note('Uno');
    progress.note('Dos');
    await expect(progress.flush()).resolves.toBeUndefined();
    expect(parseProgress(saved.at(-1))).toHaveLength(2);
  });
});

describe('research progress helpers', () => {
  it('drops malformed steps', () => {
    expect(parseProgress([{ id: 1 }, null, 'x'])).toEqual([]);
    expect(parseProgress(null)).toEqual([]);
  });

  it('names a source by its host', () => {
    expect(shortSourceName('https://www.biblegateway.com/x', 'T')).toBe(
      'biblegateway.com',
    );
    expect(shortSourceName(null, 'Nota')).toBe('Nota');
  });
});
