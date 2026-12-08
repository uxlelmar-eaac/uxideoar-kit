/**
 * MVP smoke test: the path an invited user walks, end to end, against a real
 * Postgres and the real ffmpeg on this machine.
 *
 * ROOT invites a user -> the user signs in -> connects an AI (a fake
 * OpenAI-compatible server on loopback stands in for the provider) -> drafts a
 * script -> creates a studio project -> renders it -> downloads the MP4.
 *
 * Voice is off so the run needs no network (edge-tts talks to Microsoft).
 * Run it like the reference suite: `DATABASE_URL=... pnpm test:e2e`; it skips
 * itself without a database.
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'http';
import * as request from 'supertest';
import { AllExceptionsFilter } from '../src/common/infrastructure/http/all-exceptions.filter';
import { E2E_ROOT, hasDatabase } from './setup-e2e';

const describeE2E = hasDatabase() ? describe : describe.skip;

const FAKE_SCRIPT =
  'Los volcanes nacen donde la tierra se abre. La lava sube, se enfría y forma montañas nuevas. Así cambia el planeta, despacio y sin parar.';

/** Answers every chat completion with the same short script. */
const startFakeProvider = async (): Promise<{
  server: HttpServer;
  baseUrl: string;
}> => {
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({ choices: [{ message: { content: FAKE_SCRIPT } }] }),
      );
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${port}/v1` };
};

/** Fails with the response body, so a broken step says why. */
const expectStatus = (response: request.Response, status: number): void => {
  if (response.status !== status) {
    throw new Error(
      `${response.request.method} ${response.request.url} -> ${response.status}: ${JSON.stringify(response.body)}`,
    );
  }
};

const cookiesOf = (response: request.Response): string[] =>
  response.headers['set-cookie'] as unknown as string[];

describeE2E('MVP smoke (e2e)', () => {
  let app: INestApplication;
  let provider: { server: HttpServer; baseUrl: string };
  let dataDir: string;

  const api = () => request(app.getHttpServer() as unknown as Server);

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'uxideoar-smoke-'));
    process.env.RENDER_WORKSPACE_DIR = join(dataDir, 'render');
    process.env.ASSETS_DIR = join(dataDir, 'assets');
    process.env.STUDIO_STORAGE_DIR = join(dataDir, 'studio');
    process.env.AI_SECRET_KEY ??= 'smoke-test-ai-secret-key-of-32-characters!';
    process.env.RENDER_WORKER_ENABLED = 'true';
    provider = await startFakeProvider();

    const { runRootSeed } = await import('../src/modules/seeds/seed-root');
    await runRootSeed();
    const { AppModule } = (await import('../src/app.module')) as {
      AppModule: new () => unknown;
    };
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: true });
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await new Promise(resolve => provider?.server.close(resolve));
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('takes an invited user from sign-in to a downloaded MP4', async () => {
    const rootLogin = await api()
      .post('/auth/login')
      .send({ email: E2E_ROOT.email, password: E2E_ROOT.password });
    expectStatus(rootLogin, 201);

    const email = `smoke-${Date.now()}@e2e.test`;
    const password = 'Smoke-User-Pass1!';
    const invited = await api()
      .post('/root/users')
      .set('Cookie', cookiesOf(rootLogin))
      .send({
        email,
        passwordHash: password,
        role: 'CLIENT',
        isEmailVerified: true,
      });
    expectStatus(invited, 201);

    const login = await api().post('/auth/login').send({ email, password });
    expectStatus(login, 201);
    const session = cookiesOf(login);

    const connected = await api()
      .put('/ai/providers/local')
      .set('Cookie', session)
      .send({ baseUrl: provider.baseUrl, model: 'smoke-model' });
    expectStatus(connected, 200);

    const draft = await api()
      .post('/render-jobs/scripts')
      .set('Cookie', session)
      .send({ topic: 'Cómo nacen los volcanes' });
    expectStatus(draft, 201);
    const scriptText = (draft.body as { scriptText: string }).scriptText;
    expect(scriptText).toContain('volcanes');

    const styles = await api().get('/styles/cards').set('Cookie', session);
    expectStatus(styles, 200);
    const cards = (
      Array.isArray(styles.body) ? styles.body : styles.body.cards
    ) as Array<{
      id: string;
    }>;
    const project = await api()
      .post('/studio/projects')
      .set('Cookie', session)
      .send({ styleId: cards[0].id, title: 'Volcanes' });
    expectStatus(project, 201);
    const projectId = (project.body as { id: string }).id;

    const created = await api()
      .post('/render-jobs')
      .set('Cookie', session)
      .send({
        templateId: 'explainer-horizontal',
        scriptText,
        voiceEnabled: false,
        studioProjectId: projectId,
      });
    expectStatus(created, 201);
    const jobId = (created.body as { id: string }).id;

    let status = 'QUEUED';
    for (
      let attempt = 0;
      attempt < 90 && !['SUCCEEDED', 'FAILED'].includes(status);
      attempt++
    ) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const job = await api()
        .get(`/render-jobs/${jobId}`)
        .set('Cookie', session);
      status = (job.body as { status: string; failureReason: string | null })
        .status;
      if (status === 'FAILED') {
        throw new Error(
          `Render failed: ${(job.body as { failureReason: string }).failureReason}`,
        );
      }
    }
    expect(status).toBe('SUCCEEDED');

    const video = await api()
      .get(`/render-jobs/${jobId}/artifacts/VIDEO`)
      .set('Cookie', session)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expectStatus(video, 200);
    expect(video.headers['content-type']).toBe('video/mp4');
    const bytes = video.body as Buffer;
    expect(bytes.length).toBeGreaterThan(10_000);
    expect(bytes.subarray(4, 8).toString('ascii')).toBe('ftyp');

    const file = join(dataDir, 'downloaded.mp4');
    writeFileSync(file, bytes);
    const seconds = Number(
      execFileSync('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        file,
      ])
        .toString()
        .trim(),
    );
    // A short script narrates in well under a minute; a runaway filter does not.
    expect(seconds).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(60);
  });
});
