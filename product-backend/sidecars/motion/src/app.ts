/**
 * HTTP surface shared by every Uxideoar render sidecar:
 *
 *   POST /v1/jobs              { task, ...payload } -> 202 { id }
 *   GET  /v1/jobs/:id          -> { status, error?, seconds?, framesPerSecond? }
 *   GET  /v1/jobs/:id/result   -> video/mp4
 *   GET  /health               -> { ok, tasks[] }
 *
 * A bearer token is required when MOTION_TOKEN is set.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { JobQueue } from './jobs.ts';
import { PayloadError, TASKS, parsePayload } from './payload.ts';
import { renderClip } from './render.ts';
import { TEMPLATES } from './templates/index.ts';

const MAX_BODY_BYTES = 60 * 1024 * 1024;

export interface AppOptions {
  readonly token: string;
  readonly concurrency: number;
  /** False when FFmpeg is missing: health reports it and no job is accepted. */
  readonly ready: () => boolean;
}

const send = (response: ServerResponse, status: number, body: unknown): void => {
  const json = JSON.stringify(body);
  response.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json) });
  response.end(json);
};

const readJson = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new PayloadError('The job body is too large.');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new PayloadError('The job body is not JSON.');
  }
};

const authorized = (request: IncomingMessage, token: string): boolean => {
  if (!token) return true;
  const header = request.headers.authorization ?? '';
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

export const createApp = (options: AppOptions): { server: Server; queue: JobQueue } => {
  const queue = new JobQueue(options.concurrency);

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? '/', 'http://sidecar');
    if (request.method === 'GET' && url.pathname === '/health') {
      return send(response, 200, { ok: options.ready(), tasks: options.ready() ? TASKS : [], pending: queue.pending });
    }
    if (!authorized(request, options.token)) return send(response, 401, { error: 'Missing or wrong token.' });
    if (request.method === 'POST' && url.pathname === '/v1/jobs') {
      if (!options.ready()) return send(response, 503, { error: 'FFmpeg is not available.' });
      const payload = parsePayload(await readJson(request));
      const template = TEMPLATES[payload.task];
      const job = await queue.submit(payload.task, (resultPath) => renderClip(payload, template, resultPath));
      return send(response, 202, { id: job.id });
    }
    const match = /^\/v1\/jobs\/([\w-]+)(\/result)?$/u.exec(url.pathname);
    if (request.method === 'GET' && match) {
      const job = queue.get(match[1]);
      if (!job) return send(response, 404, { error: 'Unknown job.' });
      if (!match[2]) {
        return send(response, 200, {
          status: job.status,
          ...(job.error ? { error: job.error } : {}),
          ...(job.outcome ?? {}),
        });
      }
      if (job.status !== 'done') return send(response, 409, { error: 'The clip is not ready.' });
      const { size } = await stat(job.resultPath);
      response.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': size });
      createReadStream(job.resultPath).pipe(response);
      return;
    }
    send(response, 404, { error: 'Not found.' });
  };

  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      if (response.headersSent) return response.destroy();
      if (error instanceof PayloadError) return send(response, 400, { error: error.message });
      send(response, 500, { error: 'The sidecar could not take the job.' });
    });
  });
  server.on('close', () => queue.close());
  return { server, queue };
};
