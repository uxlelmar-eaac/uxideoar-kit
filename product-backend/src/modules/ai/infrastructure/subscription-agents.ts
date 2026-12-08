import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

/**
 * Runs `scripts/subscription-agents.mjs` next to the backend: the official
 * agents (Claude Code, Codex, Grok Build, Antigravity), each user in their own
 * folder. It listens on loopback with a token that changes on every start, and
 * dies with the backend because its stdin is our pipe.
 */

export type SubscriptionAction = 'login' | 'code' | 'cancel' | 'logout';

export interface SubscriptionLimitWindow {
  readonly name: string;
  readonly used: number;
  readonly resetsAt: string | null;
}

export interface SubscriptionEngineView {
  readonly installed: boolean;
  readonly installing: boolean;
  readonly installError: string | null;
  readonly size: string | null;
  readonly account: {
    readonly connected: boolean;
    readonly who: string | null;
    readonly plan: string | null;
    /** `url` is only ever an https sign-in page of the vendor. */
    readonly connecting: {
      readonly url: string | null;
      readonly userCode: string | null;
      readonly needsCode: boolean;
      readonly codeSent: boolean;
      readonly starting: boolean;
    } | null;
    readonly error: string | null;
  };
  readonly limits: readonly SubscriptionLimitWindow[] | null;
}

export class SubscriptionAgentsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const REQUEST_TIMEOUT_MS = 20_000;
const START_TIMEOUT_MS = 15_000;

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose =>
  value && typeof value === 'object' ? (value as Loose) : {};
const text = (value: unknown, max = 300): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

function httpsUrl(value: unknown): string | null {
  const raw = text(value, 2000);
  if (!raw) return null;
  try {
    return new URL(raw).protocol === 'https:' ? raw : null;
  } catch {
    return null;
  }
}

const SECRET_PATTERN =
  /(sk-[\w-]{8,}|xai-[\w-]{8,}|AIza[\w-]{20,}|ya29\.[\w.-]+|Bearer\s+[\w.~+/=-]{8,}|\b[a-f0-9]{32,}\b)/gi;

/** Tokens and keys out of anything the bridge prints before it reaches the logs. */
export const redactSecrets = (text: string): string =>
  text.replace(SECRET_PATTERN, '[redacted]');

const BRIDGE_HIDDEN_ENV =
  /^(DATABASE_URL|JWT_.*|AI_SECRET_KEY|GOOGLE_OAUTH_.*|SMTP_PASS|SUR_SEED_.*|SUR_PASSWORD|POSTGRES_PASSWORD|.*_RENDERER_TOKEN|GPU_WORKER_TOKEN)$/i;

/** What the bridge process gets: no database, session or encryption secrets. */
export function bridgeEnv(
  env: NodeJS.ProcessEnv,
  token: string,
  home?: string,
): NodeJS.ProcessEnv {
  const kept = Object.fromEntries(
    Object.entries(env).filter(([name]) => !BRIDGE_HIDDEN_ENV.test(name)),
  );
  return {
    ...kept,
    UXIDEOAR_BRIDGE_TOKEN: token,
    ...(home ? { UXIDEOAR_BRIDGE_HOME: home } : {}),
  };
}

/** Keeps only the fields the panel shows, whatever else the process sends. */
export function sanitizeEngine(raw: unknown): SubscriptionEngineView {
  const body = record(raw);
  const account = record(body.account);
  const connecting = account.connecting ? record(account.connecting) : null;
  const limits = Array.isArray(body.limits)
    ? body.limits
        .map(record)
        .filter(w => text(w.name) && Number.isFinite(w.used))
        .slice(0, 8)
        .map(w => ({
          name: text(w.name, 80) ?? '',
          used: Math.max(0, Math.min(100, Number(w.used))),
          resetsAt: text(w.resetsAt, 40),
        }))
    : null;
  return {
    installed: body.installed === true,
    installing: body.installing === true,
    installError: text(body.installError),
    size: text(body.size, 20),
    account: {
      connected: account.connected === true,
      who: text(account.who, 120),
      plan: text(account.plan, 60),
      connecting: connecting
        ? {
            url: httpsUrl(connecting.url),
            userCode: text(connecting.userCode, 20),
            needsCode: connecting.needsCode === true,
            codeSent: connecting.codeSent === true,
            starting: connecting.starting === true,
          }
        : null,
      error: text(account.error),
    },
    limits,
  };
}

@Injectable()
export class SubscriptionAgents implements OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionAgents.name);
  private readonly token = randomBytes(24).toString('base64url');
  private child: ChildProcess | null = null;
  private ready: Promise<string> | null = null;

  /** Where turns go for this user: an OpenAI-compatible base URL and its bearer. */
  async endpointFor(
    userId: number,
  ): Promise<{ baseUrl: string; token: string }> {
    const origin = await this.start();
    return { baseUrl: `${origin}/u/${userId}/v1`, token: this.token };
  }

  async engine(
    userId: number,
    engine: string,
    action?: SubscriptionAction,
    code?: string,
  ): Promise<SubscriptionEngineView> {
    const path = `/engines/${encodeURIComponent(engine)}${action ? `/${action}` : ''}`;
    return sanitizeEngine(
      await this.request(
        userId,
        path,
        action ? { method: 'POST', body: code ? { code } : {} } : {},
      ),
    );
  }

  /** `null` when the engine and its account answer; otherwise the reason. */
  async check(userId: number, engine: string): Promise<string | null> {
    try {
      await this.request(userId, `/models/${encodeURIComponent(engine)}`);
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : String(cause);
    }
  }

  onModuleDestroy(): void {
    this.child?.kill();
    this.child = null;
    this.ready = null;
  }

  private async request(
    userId: number,
    path: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const { baseUrl, token } = await this.endpointFor(userId);
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new SubscriptionAgentsError(
        `Los agentes no respondieron: ${reason}`,
        503,
      );
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new SubscriptionAgentsError(
        text(record(record(body).error).message) ??
          `Los agentes respondieron ${response.status}.`,
        response.status,
      );
    }
    return body;
  }

  private start(): Promise<string> {
    if (this.ready && this.child && this.child.exitCode === null)
      return this.ready;
    const script =
      process.env.AI_AGENTS_SCRIPT ??
      join(process.cwd(), 'scripts', 'subscription-agents.mjs');
    const child = spawn(process.execPath, [script, '--port', '0'], {
      env: bridgeEnv(process.env, this.token, process.env.AI_AGENTS_HOME),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child = child;
    child.stderr?.on('data', (chunk: Buffer) =>
      this.logger.warn(redactSecrets(chunk.toString().trim())),
    );
    child.on('exit', code => {
      if (this.child === child) {
        this.child = null;
        this.ready = null;
      }
      this.logger.log(`Agentes de suscripción cerrados (código ${code}).`);
    });
    this.ready = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new SubscriptionAgentsError('Los agentes no arrancaron.', 503),
          ),
        START_TIMEOUT_MS,
      );
      let output = '';
      child.stdout?.on('data', (chunk: Buffer) => {
        output += chunk.toString();
        const port = /UXIDEOAR_AGENTS_READY (\d+)/.exec(output)?.[1];
        if (port) {
          clearTimeout(timer);
          resolve(`http://127.0.0.1:${port}`);
        }
      });
      child.on('error', error => {
        clearTimeout(timer);
        reject(
          new SubscriptionAgentsError(
            `No se pudieron arrancar los agentes: ${error.message}`,
            503,
          ),
        );
      });
      child.on('exit', () => {
        clearTimeout(timer);
        reject(
          new SubscriptionAgentsError(
            'Los agentes se cerraron al arrancar.',
            503,
          ),
        );
      });
    });
    this.ready.catch(() => {
      if (this.child === child) this.child = null;
      this.ready = null;
    });
    return this.ready;
  }
}
