import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoryboard, updateStoryboard } from './storyboards.api';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('@/common/api/HttpClient', () => ({ httpClient: http }));

const raw = (scenes: unknown[]) => ({ id: 'sb1', title: 'T', scenes, projects: [] });

describe('storyboards api', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads scenes with ids and history, dropping unreadable ones', async () => {
    http.get.mockResolvedValue(raw([{ id: 'a', text: 'Hola', backgroundId: 4 }, 42]));
    const board = await getStoryboard('sb1');
    expect(board.scenes).toEqual([{ id: 'a', text: 'Hola', backgroundId: 4, history: [4] }]);
  });

  it('sends empty scenes too and caps each history', async () => {
    http.patch.mockResolvedValue(raw([]));
    const history = Array.from({ length: 50 }, (_, index) => index + 1);
    await updateStoryboard('sb1', {
      scenes: [
        { id: 'a', text: '', backgroundId: null, history: [] },
        { id: 'b', text: 'Algo', backgroundId: 50, history },
      ],
    });
    const body = http.patch.mock.calls[0][1] as { scenes: Array<{ id: string; history?: number[] }> };
    expect(body.scenes.map(scene => scene.id)).toEqual(['a', 'b']);
    expect(body.scenes[1].history).toHaveLength(40);
    expect(body.scenes[1].history?.at(-1)).toBe(50);
  });
});
