/**
 * Wait until Postgres accepts connections before seed / boot.
 *
 * Docker already does this in `entrypoint.sh` with `nc`. `pnpm run dev` used to
 * run the seed immediately, so a single LAN blip (remote DB, P1001) killed the
 * process with no retry. Same policy: exponential backoff with configurable caps.
 */

export type WaitForDatabaseClient = {
  $connect(): Promise<void>;
  $disconnect(): Promise<void>;
  // Prisma types `$queryRaw` as generic; we only need a connectivity probe.
  $queryRaw(
    query: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<unknown>;
};

export type WaitForDatabaseOptions = {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: {
    attempt: number;
    maxAttempts: number;
    delayMs: number;
    error: unknown;
  }) => void;
};

const envInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

const defaultSleep = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

export async function waitForDatabase(
  client: WaitForDatabaseClient,
  options: WaitForDatabaseOptions = {},
): Promise<void> {
  const maxAttempts =
    options.maxAttempts ?? envInt('DB_WAIT_MAX_ATTEMPTS', 10);
  const maxDelayMs =
    options.maxDelayMs ?? envInt('DB_WAIT_MAX_DELAY_MS', 30_000);
  let delayMs =
    options.initialDelayMs ?? envInt('DB_WAIT_INITIAL_DELAY_MS', 1_000);
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await client.$connect();
      await client.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      lastError = error;
      await client.$disconnect().catch(() => undefined);
      if (attempt >= maxAttempts) break;
      options.onRetry?.({ attempt, maxAttempts, delayMs, error });
      await sleep(delayMs);
      delayMs = Math.min(delayMs * 2, maxDelayMs);
    }
  }

  throw lastError;
}
