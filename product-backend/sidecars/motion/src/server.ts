import { spawnSync } from 'node:child_process';
import { createApp } from './app.ts';
import { ffmpegPath } from './render.ts';

const positiveInt = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const hasFfmpeg = spawnSync(ffmpegPath(), ['-version'], { stdio: 'ignore' }).status === 0;
if (!hasFfmpeg) console.error('uxideoar-motion: ffmpeg not found; jobs are refused until it is installed.');

const token = process.env.MOTION_TOKEN?.trim() ?? '';
// The image sets SIDECAR_REQUIRE_TOKEN=1: an open renderer on the shared network
// would let any container queue CPU-heavy jobs.
if (!token && process.env.SIDECAR_REQUIRE_TOKEN === '1') {
  console.error('uxideoar-motion: MOTION_TOKEN is required (set MOTION_RENDERER_TOKEN in the backend .env).');
  process.exit(1);
}

const port = positiveInt(process.env.PORT, 4100);
const { server, queue } = createApp({
  token,
  concurrency: positiveInt(process.env.MOTION_CONCURRENCY, 2),
  ready: () => hasFfmpeg,
});

server.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(`uxideoar-motion listening on ${port}`);
});

const stop = (): void => {
  server.close();
  void queue.drain().finally(() => process.exit(0));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
