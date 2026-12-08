/**
 * SUITE E2E DE REFERENCIA — `/health` y `/auth/login`.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * ESTA SUITE NO SE EJECUTA CON `npm test`.
 *
 * `npm test` la ignora explícitamente (`testPathIgnorePatterns` incluye
 * `\.e2e-spec\.ts$` en el bloque `jest` de package.json), porque necesita dos
 * cosas que la suite unitaria no tiene:
 *
 *   1. El CLIENTE DE PRISMA GENERADO. `AppModule` importa `PrismaService`, que
 *      extiende `PrismaClient`. Sin `npx prisma generate` el módulo no arranca.
 *   2. Una BASE DE DATOS PostgreSQL real accesible por `DATABASE_URL`, con las
 *      migraciones aplicadas (`npx prisma migrate deploy`).
 *
 * CÓMO EJECUTARLA EN TU MÁQUINA
 * ─────────────────────────────
 *   # opción A — Testcontainers (ver test/setup-e2e.ts para el globalSetup)
 *   npm i -D testcontainers @testcontainers/postgresql
 *   npm run prisma:generate
 *   npm run test:e2e
 *
 *   # opción B — base de datos de test ya levantada
 *   npm run prisma:generate
 *   export DATABASE_URL=postgresql://user:pass@localhost:5432/app_test
 *   npx prisma migrate deploy
 *   npm run test:e2e
 *
 * Si `DATABASE_URL` no está definida, la suite se salta entera en lugar de
 * fallar (`describeE2E` = `describe.skip`), para que un `test:e2e` en un
 * entorno sin BD no rompa el pipeline por una razón que no es un bug.
 * ══════════════════════════════════════════════════════════════════════════
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import type { Server } from 'http';
import * as request from 'supertest';
import { AllExceptionsFilter } from '../src/common/infrastructure/http/all-exceptions.filter';
import { E2E_ROOT, hasDatabase } from './setup-e2e';

const describeE2E = hasDatabase() ? describe : describe.skip;

describeE2E('API (e2e)', () => {
  let app: INestApplication;

  /** Cliente supertest sobre el servidor tipado (`getHttpServer()` es `any`). */
  function api() {
    const server = app.getHttpServer() as unknown as Server;
    return request(server);
  }

  beforeAll(async () => {
    // `AppModule` se importa AQUÍ y no arriba a propósito: al cargarlo se
    // ejecuta `ConfigModule.forRoot({ validate })`, que lanza si falta
    // `DATABASE_URL`. Con un import estático, el fichero reventaría al
    // cargarse y `describe.skip` no llegaría a aplicarse.
    const { AppModule } = (await import('../src/app.module')) as {
      AppModule: new () => unknown;
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ bodyParser: true });
    // Mismo pipeline que `main.ts`: sin esto los tests validarían otra app.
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
  });

  describe('GET /health', () => {
    it('responde 200 sin autenticación (lo consumen Docker y los balanceadores)', async () => {
      const response = await api().get('/health');
      expect(response.status).toBe(200);
      const expected: { status: unknown } = { status: expect.any(String) };
      expect(response.body).toMatchObject(expected);
    });

    it('devuelve la cabecera de correlación x-request-id', async () => {
      const response = await api().get('/health');
      expect(response.headers['x-request-id']).toEqual(expect.any(String));
    });
  });

  describe('POST /auth/login', () => {
    it('autentica al ROOT sembrado y emite las dos cookies httpOnly', async () => {
      const response = await api()
        .post('/auth/login')
        .send({ email: E2E_ROOT.email, password: E2E_ROOT.password });

      expect(response.status).toBe(201);

      const cookies = response.headers['set-cookie'] as unknown as string[];
      const access = cookies.find(c => c.startsWith('access_token='));
      const refresh = cookies.find(c => c.startsWith('refresh_token='));

      expect(access).toContain('HttpOnly');
      expect(access).toContain('SameSite=Lax');
      expect(refresh).toContain('HttpOnly');
      expect(refresh).toContain('SameSite=Strict');
      // La cookie de refresh está acotada a /auth: ningún otro endpoint la ve.
      expect(refresh).toContain('Path=/auth');
    });

    it('NUNCA devuelve el passwordHash en el cuerpo de la respuesta', async () => {
      const response = await api()
        .post('/auth/login')
        .send({ email: E2E_ROOT.email, password: E2E_ROOT.password });

      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain('$2b$');
    });

    it('rechaza credenciales incorrectas con 401 y el shape de error unificado', async () => {
      const response = await api()
        .post('/auth/login')
        .send({ email: E2E_ROOT.email, password: 'Contrasena-Mala1!' });

      expect(response.status).toBe(401);
      const expected: {
        statusCode: number;
        error: unknown;
        message: unknown;
        requestId: unknown;
        path: string;
      } = {
        statusCode: 401,
        error: expect.any(String),
        message: expect.any(String),
        requestId: expect.any(String),
        path: '/auth/login',
      };
      expect(response.body).toMatchObject(expected);
    });

    it('devuelve el mismo 401 para un usuario inexistente (no enumera cuentas)', async () => {
      const response = await api()
        .post('/auth/login')
        .send({ email: 'nadie@e2e.test', password: 'Contrasena-Mala1!' });

      expect(response.status).toBe(401);
    });

    // El guard de passport (LocalAuthGuard) corre antes que los pipes: un
    // cuerpo sin contraseña nunca llega al ValidationPipe y responde 401.
    it('rechaza un cuerpo incompleto con 401 sin llegar al ValidationPipe', async () => {
      const response = await api()
        .post('/auth/login')
        .send({ email: 'no-es-un-email' });

      expect(response.status).toBe(401);
      const body = response.body as unknown as { statusCode?: number };
      expect(body.statusCode).toBe(401);
    });
  });

  describe('rutas protegidas (deny by default)', () => {
    it('GET /users/me sin cookie responde 401', async () => {
      const response = await api().get('/users/me');
      expect(response.status).toBe(401);
    });

    it('GET /users/me con la cookie del login responde 200 y sin passwordHash', async () => {
      const login = await api()
        .post('/auth/login')
        .send({ email: E2E_ROOT.email, password: E2E_ROOT.password });

      const cookies = login.headers['set-cookie'] as unknown as string[];
      const response = await api().get('/users/me').set('Cookie', cookies);

      expect(response.status).toBe(200);
      expect(response.body).not.toHaveProperty('passwordHash');
    });
  });
});
