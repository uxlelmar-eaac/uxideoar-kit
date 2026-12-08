import { EventEmitter } from 'node:events';
import { JobProcessRegistry, runProcessWithSpawn } from './process-runner';

jest.mock('node:child_process', () => ({
  spawn: jest.fn(),
}));

import { spawn } from 'node:child_process';

describe('JobProcessRegistry', () => {
  it('aborts the active controller for a job', () => {
    const registry = new JobProcessRegistry();
    const signal = registry.begin('job-1');
    expect(signal.aborted).toBe(false);
    registry.abort('job-1');
    expect(signal.aborted).toBe(true);
  });
});

describe('runProcessWithSpawn', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('resolves when the child exits 0', async () => {
    const child = new EventEmitter() as EventEmitter & {
      killed: boolean;
      exitCode: number | null;
      kill: jest.Mock;
    };
    child.killed = false;
    child.exitCode = null;
    child.kill = jest.fn();
    (spawn as jest.Mock).mockReturnValue(child);

    const done = runProcessWithSpawn('ffmpeg', ['-version']);
    child.exitCode = 0;
    child.emit('close', 0);
    await expect(done).resolves.toBeUndefined();
  });

  it('puts the tail of stderr in the error when the child fails', async () => {
    const child = new EventEmitter() as EventEmitter & {
      killed: boolean;
      exitCode: number | null;
      kill: jest.Mock;
      stderr: EventEmitter;
    };
    child.killed = false;
    child.exitCode = null;
    child.kill = jest.fn();
    child.stderr = new EventEmitter();
    (spawn as jest.Mock).mockReturnValue(child);

    const done = runProcessWithSpawn('ffmpeg', ['-i', 'missing.jpg']);
    child.stderr.emit('data', Buffer.from('x'.repeat(2_000)));
    child.stderr.emit('data', Buffer.from('missing.jpg: No such file or directory\n'));
    child.exitCode = 254;
    child.emit('close', 254);

    const error = (await done.catch((caught: Error) => caught)) as Error;
    expect(error.message).toMatch(/^ffmpeg exited with code 254: x+missing\.jpg: No such file or directory$/);
    expect(error.message.length).toBeLessThan(500);
  });

  it('kills the child when the signal aborts', async () => {
    const child = new EventEmitter() as EventEmitter & {
      killed: boolean;
      exitCode: number | null;
      kill: jest.Mock;
    };
    child.killed = false;
    child.exitCode = null;
    child.kill = jest.fn(() => {
      child.killed = true;
      child.exitCode = null;
      queueMicrotask(() => child.emit('close', 1));
    });
    (spawn as jest.Mock).mockReturnValue(child);

    const controller = new AbortController();
    const done = runProcessWithSpawn('ffmpeg', ['-i', 'x'], {
      signal: controller.signal,
    });
    controller.abort();
    await expect(done).rejects.toThrow(/aborted/);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });
});
