/**
 * Avatars end to end (AV-7.1) against a real Postgres and the real ffmpeg:
 * create an avatar, generate candidates, anchor one, generate the set,
 * approve it, then lay it over finished 16:9 and 9:16 renders and remove it.
 *
 * The image provider and the matte sidecar are loopback fakes
 * (`avatars-fakes.ts`); nothing leaves the machine. Run it like the smoke
 * suite: `DATABASE_URL=... pnpm test:e2e` on a database with the avatars
 * migration applied; it skips itself without a database.
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as request from 'supertest';
import { AllExceptionsFilter } from '../src/common/infrastructure/http/all-exceptions.filter';
import {
  figurePng,
  startFakeAvatarServices,
  type FakeAvatarServices,
} from './avatars-fakes';
import { E2E_ROOT, hasDatabase } from './setup-e2e';

const describeE2E = hasDatabase() ? describe : describe.skip;

const SCRIPT =
  'Hola, soy tu presentadora. Hoy vemos cómo se forma un arcoíris después de la lluvia.';

interface ShotView {
  id: string;
  status: string;
  group: string;
  hasImage: boolean;
}
interface AvatarBody {
  id: string;
  ready: boolean;
  status: string;
  shots: ShotView[];
}
interface OverlayBody {
  status: string;
  failureReason: string | null;
  hasOriginal: boolean;
}

const expectStatus = (response: request.Response, status: number): void => {
  if (response.status !== status) {
    throw new Error(
      `${response.request.method} ${response.request.url} -> ${response.status}: ${JSON.stringify(response.body)}`,
    );
  }
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const binary = (req: request.Test) =>
  req.buffer(true).parse((res, done) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });

const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

describeE2E('Avatars (e2e)', () => {
  let app: INestApplication;
  let fakes: FakeAvatarServices;
  let dataDir: string;
  let session: string[];

  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- Nest types the server as any.
  const api = () => request(app.getHttpServer());
  const as = (req: request.Test) => req.set('Cookie', session);

  const avatar = async (id: string): Promise<AvatarBody> => {
    const response = await as(api().get(`/avatars/${id}`));
    expectStatus(response, 200);
    return response.body as AvatarBody;
  };

  /** Waits until no shot is queued or generating. */
  const settle = async (id: string): Promise<AvatarBody> => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const view = await avatar(id);
      if (!view.shots.some(s => ['queued', 'generating'].includes(s.status)))
        return view;
      await sleep(1000);
    }
    throw new Error('Avatar shots never settled');
  };

  const render = async (templateId: string): Promise<string> => {
    const created = await as(api().post('/render-jobs')).send({
      templateId,
      scriptText: SCRIPT,
      voiceEnabled: false,
    });
    expectStatus(created, 201);
    const jobId = (created.body as { id: string }).id;
    for (let attempt = 0; attempt < 180; attempt++) {
      const job = await as(api().get(`/render-jobs/${jobId}`));
      const body = job.body as { status: string; failureReason: string };
      if (body.status === 'SUCCEEDED') return jobId;
      if (body.status === 'FAILED')
        throw new Error(`Render failed: ${body.failureReason}`);
      await sleep(1000);
    }
    throw new Error('Render timed out');
  };

  const video = async (jobId: string): Promise<Buffer> => {
    const response = await binary(
      as(api().get(`/render-jobs/${jobId}/artifacts/VIDEO`)),
    );
    expectStatus(response, 200);
    return response.body as Buffer;
  };

  const overlayUntil = async (
    jobId: string,
    done: string,
  ): Promise<OverlayBody> => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const response = await as(
        api().get(`/render-jobs/${jobId}/avatar-overlay`),
      );
      expectStatus(response, 200);
      const body = response.body as OverlayBody;
      if (body.status === done) return body;
      if (body.status === 'failed')
        throw new Error(`Overlay failed: ${body.failureReason}`);
      await sleep(1000);
    }
    throw new Error(`Overlay never reached ${done}`);
  };

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'uxideoar-avatars-'));
    process.env.RENDER_WORKSPACE_DIR = join(dataDir, 'render');
    process.env.ASSETS_DIR = join(dataDir, 'assets');
    process.env.STUDIO_STORAGE_DIR = join(dataDir, 'studio');
    process.env.AVATARS_STORAGE_DIR = join(dataDir, 'avatars');
    process.env.AI_SECRET_KEY ??= 'avatars-e2e-ai-secret-key-of-32-chars!!';
    process.env.RENDER_WORKER_ENABLED = 'true';
    process.env.AVATAR_QUEUE_ENABLED = 'true';
    delete process.env.GPU_WORKER_URL;
    delete process.env.RHUBARB_PATH;
    fakes = await startFakeAvatarServices(figurePng(dataDir));
    process.env.MATTE_URL = fakes.matteUrl;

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

    const rootLogin = await api()
      .post('/auth/login')
      .send({ email: E2E_ROOT.email, password: E2E_ROOT.password });
    expectStatus(rootLogin, 201);
    const email = `avatars-${Date.now()}@e2e.test`;
    const password = 'Avatars-User-Pass1!';
    const invited = await api()
      .post('/root/users')
      .set('Cookie', rootLogin.headers['set-cookie'] as unknown as string[])
      .send({
        email,
        passwordHash: password,
        role: 'CLIENT',
        isEmailVerified: true,
      });
    expectStatus(invited, 201);
    const login = await api().post('/auth/login').send({ email, password });
    expectStatus(login, 201);
    session = login.headers['set-cookie'] as unknown as string[];
    const connected = await as(api().put('/ai/providers/openai')).send({
      apiKey: 'sk-e2e-fake',
      baseUrl: fakes.imagesBaseUrl,
      model: 'e2e-image',
    });
    expectStatus(connected, 200);
  });

  afterAll(async () => {
    await app?.close();
    await new Promise(resolve => fakes?.server.close(resolve));
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('creates, anchors, generates and approves a set, then overlays it on 16:9 and 9:16', async () => {
    const created = await as(api().post('/avatars')).send({
      name: 'Avatar e2e',
      kind: 'illustrated',
      framing: 'bust',
      description: 'Presentadora caricatura de cabello corto y camisa azul',
    });
    expectStatus(created, 201);
    const id = (created.body as AvatarBody).id;

    expectStatus(
      await as(api().post(`/avatars/${id}/candidates`)).send({}),
      201,
    );
    const candidates = (await settle(id)).shots.filter(
      shot => shot.group === 'candidate' && shot.hasImage,
    );
    expect(candidates.length).toBeGreaterThan(0);

    expectStatus(
      await as(api().post(`/avatars/${id}/anchor`)).send({
        shotId: candidates[0].id,
      }),
      201,
    );
    expectStatus(
      await as(api().post(`/avatars/${id}/set`)).send({
        templateId: 'default',
      }),
      201,
    );
    const review = (await settle(id)).shots.filter(
      shot => shot.status === 'review' && shot.group !== 'candidate',
    );
    expect(review.length).toBeGreaterThan(0);
    for (const shot of review)
      expectStatus(
        await as(api().post(`/avatars/${id}/shots/${shot.id}/approve`)),
        201,
      );
    const ready = await avatar(id);
    expect(ready.ready).toBe(true);
    expect(fakes.imageCalls()).toBeGreaterThan(review.length);

    for (const templateId of ['explainer-horizontal', 'vertical-reel']) {
      const jobId = await render(templateId);
      const before = sha(await video(jobId));

      expectStatus(
        await as(api().post(`/render-jobs/${jobId}/avatar-overlay`)).send({
          avatarId: id,
          placement:
            templateId === 'vertical-reel' ? 'corner-br' : 'lower-third',
        }),
        201,
      );
      const applied = await overlayUntil(jobId, 'applied');
      expect(applied.hasOriginal).toBe(true);
      expect(sha(await video(jobId))).not.toBe(before);

      const original = await binary(
        as(api().get(`/render-jobs/${jobId}/avatar-overlay/original`)),
      );
      expectStatus(original, 200);
      expect(sha(original.body as Buffer)).toBe(before);

      expectStatus(
        await as(api().delete(`/render-jobs/${jobId}/avatar-overlay`)),
        200,
      );
      await overlayUntil(jobId, 'removed');
      expect(sha(await video(jobId))).toBe(before);
    }
  }, 600_000);
});
