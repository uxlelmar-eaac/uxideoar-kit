import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.ts';

const TOKEN = 'test-token';
const { server, queue } = createApp({ token: TOKEN, concurrency: 1, ready: () => true });
let base = '';
const auth = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await queue.drain();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('sidecar protocol', () => {
  it('reports health and its tasks without a token', async () => {
    const body = (await (await fetch(`${base}/health`)).json()) as { ok: boolean; tasks: string[] };
    assert.equal(body.ok, true);
    assert.ok(body.tasks.includes('cartoon'));
  });

  it('refuses jobs without the token or with a bad body', async () => {
    assert.equal((await fetch(`${base}/v1/jobs`, { method: 'POST', body: '{}' })).status, 401);
    const bad = await fetch(`${base}/v1/jobs`, { method: 'POST', headers: auth, body: JSON.stringify({ task: 'nope' }) });
    assert.equal(bad.status, 400);
    assert.equal((await fetch(`${base}/v1/jobs/unknown`, { headers: auth })).status, 404);
  });

  it('renders a job to an MP4 of the asked length', async () => {
    const submitted = await fetch(`${base}/v1/jobs`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ task: 'diagram', spec: { chart: 'bars', values: [1, 2] }, text: 'x', width: 160, height: 90, seconds: 1, framesPerSecond: 12 }),
    });
    assert.equal(submitted.status, 202);
    const { id } = (await submitted.json()) as { id: string };
    let state: { status: string; seconds?: number; framesPerSecond?: number } = { status: 'queued' };
    for (let attempt = 0; attempt < 100 && (state.status === 'queued' || state.status === 'running'); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      state = (await (await fetch(`${base}/v1/jobs/${id}`, { headers: auth })).json()) as typeof state;
    }
    assert.deepEqual(state, { status: 'done', seconds: 1, framesPerSecond: 12 });
    const clip = Buffer.from(await (await fetch(`${base}/v1/jobs/${id}/result`, { headers: auth })).arrayBuffer());
    assert.equal(clip.toString('ascii', 4, 8), 'ftyp');
  });
});
