import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateAllTakes, generateTake } from './audio-tracks.api';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/common/api/HttpClient', () => ({ httpClient: http }));

const track = { id: 't1', takes: [] };
const pending = (ticket: string) => ({ status: 'pending', ticket, retryAfterMs: 1 });

describe('audio track runs', () => {
  beforeEach(() => {
    http.get.mockReset();
    http.post.mockReset();
  });

  it('returns the track at once when the take is quick', async () => {
    http.post.mockResolvedValue(track);
    await expect(generateTake('t1', 'b1')).resolves.toBe(track);
    expect(http.post).toHaveBeenCalledWith('/audio-tracks/t1/blocks/b1/takes', undefined, { timeoutMs: 60_000 });
    expect(http.get).not.toHaveBeenCalled();
  });

  it('asks again with the ticket while a slow clone is still narrating', async () => {
    http.post.mockResolvedValue(pending('abc'));
    http.get.mockResolvedValueOnce(pending('abc')).mockResolvedValueOnce(track);
    await expect(generateTake('t1', 'b1')).resolves.toBe(track);
    expect(http.get).toHaveBeenCalledTimes(2);
    expect(http.get).toHaveBeenLastCalledWith('/audio-tracks/t1/runs/abc', { timeoutMs: 60_000 });
  });

  it('follows a full generation the same way and surfaces its error', async () => {
    http.post.mockResolvedValue(pending('run-1'));
    http.get.mockRejectedValue(new Error('El motor local de clonado no está encendido.'));
    await expect(generateAllTakes('t1')).rejects.toThrow('El motor local de clonado no está encendido.');
    expect(http.post).toHaveBeenCalledWith('/audio-tracks/t1/generate', undefined, { timeoutMs: 60_000 });
  });
});
