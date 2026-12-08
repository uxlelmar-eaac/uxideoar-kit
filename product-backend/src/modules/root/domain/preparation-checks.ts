/**
 * What a machine needs before it can run Uxideoar, checked against the
 * current server. Pure: the facts come from the infrastructure probe, and the
 * report never carries a secret, only whether each piece is present.
 *
 * The human copy (titles, why, install commands) lives in the frontend i18n;
 * both sides share the check ids below.
 */

export type PreparationGroup =
  | 'runtime'
  | 'system'
  | 'database'
  | 'config'
  | 'storage'
  | 'sidecars';

export type PreparationNeed = 'required' | 'recommended' | 'optional';

/** `off`: an optional piece that is simply not configured on this server. */
export type PreparationStatus = 'ok' | 'missing' | 'warning' | 'off';

export interface PreparationCheck {
  readonly id: string;
  readonly group: PreparationGroup;
  readonly need: PreparationNeed;
  readonly status: PreparationStatus;
  /** Non-secret value worth showing (a version, a count). */
  readonly detail?: string;
}

export interface PreparationReport {
  readonly environment: string;
  readonly checkedAt: string;
  readonly summary: Readonly<Record<PreparationStatus, number>>;
  readonly checks: readonly PreparationCheck[];
}

export const PREPARATION_TOOLS = [
  'ffmpeg',
  'ffprobe',
  'edgeTts',
  'python3',
  'openssl',
  'unzip',
] as const;
export type PreparationTool = (typeof PREPARATION_TOOLS)[number];

/** Tools the API itself calls; python3/unzip only feed edge-tts and agents. */
const REQUIRED_TOOLS: ReadonlySet<PreparationTool> = new Set([
  'ffmpeg',
  'ffprobe',
  'edgeTts',
  'openssl',
]);

export const PREPARATION_STORAGE_DIRS = [
  'RENDER_WORKSPACE_DIR',
  'ASSETS_DIR',
  'STUDIO_STORAGE_DIR',
  'AVATARS_STORAGE_DIR',
] as const;
export type PreparationStorageDir = (typeof PREPARATION_STORAGE_DIRS)[number];

/** Env vars by need. `AI_SECRET_KEY` becomes required in production. */
export const PREPARATION_ENV_VARS: Readonly<Record<string, PreparationNeed>> = {
  DATABASE_URL: 'required',
  JWT_SECRET: 'required',
  JWT_REFRESH_SECRET: 'required',
  SUR_SEED_EMAIL: 'required',
  SUR_SEED_PASSWORD: 'required',
  AI_SECRET_KEY: 'recommended',
  ALLOWED_ORIGINS: 'recommended',
  FRONTEND_URL: 'recommended',
  PUBLIC_URL: 'recommended',
  SMTP_HOST: 'optional',
  GOOGLE_OAUTH_CLIENT_ID: 'optional',
};

export const PREPARATION_SIDECAR_VARS = [
  'MOTION_RENDERER_URL',
  'MANIM_RENDERER_URL',
  'GPU_WORKER_URL',
  'VOICE_CLONE_URL',
  'MATTE_URL',
] as const;

export interface PreparationFacts {
  readonly nodeEnv: string;
  readonly nodeVersion: string;
  readonly tools: Readonly<Record<PreparationTool, boolean>>;
  readonly fontFilePresent: boolean;
  readonly databaseReachable: boolean;
  /** `null` when the migrations table could not be read. */
  readonly appliedMigrations: number | null;
  readonly pendingMigrations: number | null;
  readonly localMigrations: number;
  readonly envVarsSet: Readonly<Record<string, boolean>>;
  readonly writableDirs: Readonly<Record<PreparationStorageDir, boolean>>;
  /** Sidecar URL vars that are set and switched on but whose `/health` did not answer. */
  readonly sidecarsUnreachable?: readonly string[];
}

/** Shown next to an engine whose URL is set but that does not answer. */
export const SIDECAR_UNREACHABLE_DETAIL = 'no responde';

/** Docker and CI run Node 24; package.json accepts >= 20. */
export const RECOMMENDED_NODE_MAJOR = 24;
export const MINIMUM_NODE_MAJOR = 20;

const presence = (
  isPresent: boolean,
  need: PreparationNeed,
): PreparationStatus => {
  if (isPresent) return 'ok';
  if (need === 'required') return 'missing';
  return need === 'recommended' ? 'warning' : 'off';
};

/** A set URL is only `ok` when the engine answers; otherwise a warning says so. */
function sidecarCheck(facts: PreparationFacts, name: string): PreparationCheck {
  const base = {
    id: `sidecar:${name}`,
    group: 'sidecars' as const,
    need: 'optional' as const,
  };
  if (facts.envVarsSet[name] !== true) return { ...base, status: 'off' };
  if (facts.sidecarsUnreachable?.includes(name))
    return { ...base, status: 'warning', detail: SIDECAR_UNREACHABLE_DETAIL };
  return { ...base, status: 'ok' };
}

function nodeCheck(version: string): PreparationCheck {
  const major = Number(/^v?(\d+)/.exec(version)?.[1] ?? 0);
  const status: PreparationStatus =
    major >= RECOMMENDED_NODE_MAJOR
      ? 'ok'
      : major >= MINIMUM_NODE_MAJOR
        ? 'warning'
        : 'missing';
  return {
    id: 'node',
    group: 'runtime',
    need: 'required',
    status,
    detail: version,
  };
}

function databaseChecks(facts: PreparationFacts): PreparationCheck[] {
  const migrationsKnown =
    facts.databaseReachable && facts.pendingMigrations !== null;
  return [
    {
      id: 'postgres',
      group: 'database',
      need: 'required',
      status: facts.databaseReachable ? 'ok' : 'missing',
    },
    {
      id: 'migrations',
      group: 'database',
      need: 'required',
      status:
        migrationsKnown && facts.pendingMigrations === 0 ? 'ok' : 'missing',
      detail: `${facts.appliedMigrations ?? '?'}/${facts.localMigrations}`,
    },
  ];
}

function envChecks(facts: PreparationFacts): PreparationCheck[] {
  const isProduction = facts.nodeEnv === 'production';
  return Object.entries(PREPARATION_ENV_VARS).map(([name, baseNeed]) => {
    const need: PreparationNeed =
      name === 'AI_SECRET_KEY' && isProduction ? 'required' : baseNeed;
    return {
      id: `env:${name}`,
      group: 'config' as const,
      need,
      status: presence(facts.envVarsSet[name] === true, need),
    };
  });
}

function countByStatus(
  checks: readonly PreparationCheck[],
): Record<PreparationStatus, number> {
  const summary = { ok: 0, missing: 0, warning: 0, off: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

export function evaluatePreparation(
  facts: PreparationFacts,
  now: Date = new Date(),
): PreparationReport {
  const checks: PreparationCheck[] = [
    nodeCheck(facts.nodeVersion),
    ...PREPARATION_TOOLS.map(tool => {
      const need: PreparationNeed = REQUIRED_TOOLS.has(tool)
        ? 'required'
        : 'recommended';
      return {
        id: `tool:${tool}`,
        group: 'system' as const,
        need,
        status: presence(facts.tools[tool], need),
      };
    }),
    {
      id: 'font',
      group: 'system',
      need: 'required',
      status: presence(facts.fontFilePresent, 'required'),
    },
    ...databaseChecks(facts),
    ...envChecks(facts),
    ...PREPARATION_STORAGE_DIRS.map(dir => ({
      id: `dir:${dir}`,
      group: 'storage' as const,
      need: 'required' as const,
      status: presence(facts.writableDirs[dir], 'required'),
    })),
    ...PREPARATION_SIDECAR_VARS.map(name => sidecarCheck(facts, name)),
  ];
  return {
    environment: facts.nodeEnv,
    checkedAt: now.toISOString(),
    summary: countByStatus(checks),
    checks,
  };
}
