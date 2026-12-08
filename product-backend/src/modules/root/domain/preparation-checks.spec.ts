import {
  evaluatePreparation,
  type PreparationCheck,
  type PreparationFacts,
} from './preparation-checks';

const readyFacts = (
  overrides: Partial<PreparationFacts> = {},
): PreparationFacts => ({
  nodeEnv: 'development',
  nodeVersion: 'v24.19.0',
  tools: {
    ffmpeg: true,
    ffprobe: true,
    edgeTts: true,
    python3: true,
    openssl: true,
    unzip: true,
  },
  fontFilePresent: true,
  databaseReachable: true,
  appliedMigrations: 29,
  pendingMigrations: 0,
  localMigrations: 29,
  envVarsSet: {
    DATABASE_URL: true,
    JWT_SECRET: true,
    JWT_REFRESH_SECRET: true,
    SUR_SEED_EMAIL: true,
    SUR_SEED_PASSWORD: true,
    AI_SECRET_KEY: true,
    ALLOWED_ORIGINS: true,
    FRONTEND_URL: true,
    PUBLIC_URL: true,
  },
  writableDirs: {
    RENDER_WORKSPACE_DIR: true,
    ASSETS_DIR: true,
    STUDIO_STORAGE_DIR: true,
    AVATARS_STORAGE_DIR: true,
  },
  ...overrides,
});

const byId = (checks: readonly PreparationCheck[], id: string) =>
  checks.find(check => check.id === id);

describe('evaluatePreparation', () => {
  it('reports a ready server with only the optional pieces off', () => {
    const report = evaluatePreparation(
      readyFacts(),
      new Date('2026-11-19T00:00:00Z'),
    );
    expect(report.summary.missing).toBe(0);
    expect(report.summary.warning).toBe(0);
    expect(report.summary.off).toBe(7); // SMTP, Google, motion, manim, GPU, voice cloning and avatar matte.
    expect(report.checkedAt).toBe('2026-11-19T00:00:00.000Z');
    expect(byId(report.checks, 'migrations')?.detail).toBe('29/29');
  });

  it('grades Node by the engines range and the Docker/CI version', () => {
    const status = (nodeVersion: string) =>
      byId(evaluatePreparation(readyFacts({ nodeVersion })).checks, 'node')
        ?.status;
    expect(status('v26.13.0')).toBe('ok');
    expect(status('v22.1.0')).toBe('warning');
    expect(status('v18.20.0')).toBe('missing');
  });

  it('flags a missing render tool and pending migrations', () => {
    const report = evaluatePreparation(
      readyFacts({
        tools: { ...readyFacts().tools, ffmpeg: false, unzip: false },
        pendingMigrations: 2,
        appliedMigrations: 27,
      }),
    );
    expect(byId(report.checks, 'tool:ffmpeg')?.status).toBe('missing');
    expect(byId(report.checks, 'tool:unzip')?.status).toBe('warning');
    expect(byId(report.checks, 'migrations')?.status).toBe('missing');
  });

  it('marks migrations unknown as missing when the database is down', () => {
    const report = evaluatePreparation(
      readyFacts({
        databaseReachable: false,
        appliedMigrations: null,
        pendingMigrations: null,
      }),
    );
    expect(byId(report.checks, 'postgres')?.status).toBe('missing');
    expect(byId(report.checks, 'migrations')).toMatchObject({
      status: 'missing',
      detail: '?/29',
    });
  });

  it('warns when an engine URL is set but the engine does not answer', () => {
    const envVarsSet = {
      ...readyFacts().envVarsSet,
      MATTE_URL: true,
      MOTION_RENDERER_URL: true,
    };
    const report = evaluatePreparation(
      readyFacts({ envVarsSet, sidecarsUnreachable: ['MATTE_URL'] }),
    );
    expect(byId(report.checks, 'sidecar:MATTE_URL')).toMatchObject({
      status: 'warning',
      detail: 'no responde',
    });
    expect(byId(report.checks, 'sidecar:MOTION_RENDERER_URL')?.status).toBe(
      'ok',
    );
  });

  it('requires AI_SECRET_KEY only in production', () => {
    const envVarsSet = { ...readyFacts().envVarsSet, AI_SECRET_KEY: false };
    const dev = evaluatePreparation(readyFacts({ envVarsSet }));
    const prod = evaluatePreparation(
      readyFacts({ envVarsSet, nodeEnv: 'production' }),
    );
    expect(byId(dev.checks, 'env:AI_SECRET_KEY')?.status).toBe('warning');
    expect(byId(prod.checks, 'env:AI_SECRET_KEY')).toMatchObject({
      need: 'required',
      status: 'missing',
    });
  });

  it('never exposes a value, only presence', () => {
    const report = evaluatePreparation(readyFacts());
    const envChecks = report.checks.filter(check => check.group === 'config');
    expect(envChecks.every(check => check.detail === undefined)).toBe(true);
  });
});
