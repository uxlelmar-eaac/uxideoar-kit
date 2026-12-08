import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  utimesSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { retentionDays, sweepExpiredRenders } from './render-retention';

const OLD_JOB = '11111111-1111-4111-8111-111111111111';
const NEW_JOB = '22222222-2222-4222-8222-222222222222';
const DAY = 24 * 60 * 60_000;

describe('render retention', () => {
  let root: string;
  const now = Date.UTC(2026, 10, 12);

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'render-retention-'));
    for (const name of [OLD_JOB, NEW_JOB, 'not-a-job'])
      mkdirSync(join(root, name));
    const old = new Date(now - 40 * DAY);
    utimesSync(join(root, OLD_JOB), old, old);
    utimesSync(join(root, 'not-a-job'), old, old);
    const fresh = new Date(now - DAY);
    utimesSync(join(root, NEW_JOB), fresh, fresh);
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('removes only job folders older than the window', async () => {
    await expect(sweepExpiredRenders(root, 30, now)).resolves.toEqual([
      OLD_JOB,
    ]);
    expect(existsSync(join(root, OLD_JOB))).toBe(false);
    expect(existsSync(join(root, NEW_JOB))).toBe(true);
    expect(existsSync(join(root, 'not-a-job'))).toBe(true);
  });

  it('keeps everything when retention is disabled or the root is missing', async () => {
    await expect(sweepExpiredRenders(root, 0, now)).resolves.toEqual([]);
    await expect(
      sweepExpiredRenders(join(root, 'missing'), 30, now),
    ).resolves.toEqual([]);
  });

  it('reads the configured window and falls back on garbage', () => {
    const previous = process.env.RENDER_RETENTION_DAYS;
    process.env.RENDER_RETENTION_DAYS = '7';
    expect(retentionDays()).toBe(7);
    process.env.RENDER_RETENTION_DAYS = 'nope';
    expect(retentionDays()).toBe(30);
    if (previous === undefined) delete process.env.RENDER_RETENTION_DAYS;
    else process.env.RENDER_RETENTION_DAYS = previous;
  });
});
