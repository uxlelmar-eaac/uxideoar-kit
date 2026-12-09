import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readKitConfig } from '../common/config/kit-config.store';
import { openInBrowser } from '../common/infrastructure/browser-open.adapter';
import {
  getSessionToken,
  clearSessionToken,
} from '../common/security/kit-session-token';
import { startKitGateway } from '../gateway/kit-gateway.server';

/**
 * `uxideoar-kit panel` / `uxideoar-kit open`:
 * Levanta la API de control (:4080) y el gateway único en
 * `http://127.0.0.1:<KIT_UI_PORT>` (3080). Si el stack de Docker está
 * detenido, lo auto-arranca en segundo plano mientras el navegador muestra una
 * pantalla breve de carga y entra directo a `/app` en cuanto está listo.
 * El token `X-Kit-Token` solo lo inyecta el gateway server-side en `/api/kit/*`.
 */

const envPort = (name: string, fallback: number): number => {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

interface ChildSpec {
  readonly label: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly port: number;
}

const packageRoot = path.resolve(__dirname, '..', '..');

/** Resuelve el modo de ejecución: compilado (dist/main.js) o desarrollo (tsx). */
const backendSpec = (): ChildSpec => {
  const port = envPort('KIT_API_PORT', 4080);
  const entryOverride = process.env.UXIDEOAR_KIT_BACKEND_ENTRY;
  if (entryOverride && existsSync(entryOverride)) {
    return {
      label: 'API de control',
      command: process.execPath,
      args: [entryOverride],
      cwd: packageRoot,
      port,
    };
  }
  const compiledEntry = path.join(__dirname, '..', 'main.js');
  if (existsSync(compiledEntry)) {
    return {
      label: 'API de control',
      command: process.execPath,
      args: [compiledEntry],
      cwd: packageRoot,
      port,
    };
  }
  const tsxCli = path.join(
    packageRoot,
    'node_modules',
    'tsx',
    'dist',
    'cli.mjs',
  );
  const sourceEntry = path.join(__dirname, '..', 'main.ts');
  if (existsSync(tsxCli) && existsSync(sourceEntry)) {
    return {
      label: 'API de control (dev)',
      command: process.execPath,
      args: [tsxCli, sourceEntry],
      cwd: packageRoot,
      port,
    };
  }
  console.error(
    'No se encontró la API de control. Compila con `pnpm build` (dist/main.js) o instala el paquete completo.',
  );
  process.exit(1);
};

export const runPanel = async (options: { noOpen: boolean }): Promise<void> => {
  const sessionToken = await getSessionToken();
  const config = await readKitConfig();
  const apiPort = envPort('KIT_API_PORT', 4080);
  const publicPort = envPort('KIT_UI_PORT', config.uiPort || 3080);
  const frontendInternalPort = envPort('KIT_FRONTEND_INTERNAL_PORT', 3082);
  const bindHost = process.env.KIT_BIND_HOST || config.bindHost || '127.0.0.1';

  const children: ChildProcess[] = [];
  let shuttingDown = false;

  const spec = backendSpec();
  console.log(`Iniciando ${spec.label} en 127.0.0.1:${spec.port} ...`);
  const backendChild = spawn(spec.command, [...spec.args], {
    shell: false,
    stdio: 'inherit',
    env: {
      ...process.env,
      KIT_SESSION_TOKEN: sessionToken,
      KIT_API_PORT: String(apiPort),
      KIT_UI_PORT: String(publicPort),
      KIT_FRONTEND_INTERNAL_PORT: String(frontendInternalPort),
      PORT: String(spec.port),
      HOSTNAME: '127.0.0.1',
    },
    cwd: spec.cwd,
  });
  backendChild.on('exit', code => {
    if (code !== null && code !== 0 && !shuttingDown) {
      console.error(`${spec.label} terminó con código ${code}.`);
    }
  });
  children.push(backendChild);

  await waitForBackendHealth(apiPort, 15_000);

  const gateway = await startKitGateway({
    bindHost,
    publicPort,
    frontendInternalPort,
    apiPort,
    sessionToken,
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nCerrando Uxideoar Kit (${signal}) ...`);
    for (const child of children) {
      if (!child.killed) child.kill('SIGTERM');
    }
    void gateway
      .close()
      .catch(() => undefined)
      .finally(() => {
        void clearSessionToken().finally(() => process.exit(0));
      });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  const appUrl = `http://${bindHost === '0.0.0.0' ? '127.0.0.1' : bindHost}:${publicPort}/app`;
  console.log(`\nUxideoar disponible en: ${appUrl}`);
  console.log(
    'La configuración del motor local vive dentro de la app (sección "Motor local").',
  );
  console.log('Pulsa Ctrl+C para cerrar el servicio local.');

  // Auto-arrancar el stack en segundo plano si aún no está corriendo.
  void ensureStackStarted(apiPort, sessionToken, (state, error) => {
    gateway.setAutoStartState(state, error);
  });

  if (!options.noOpen) {
    console.log(`Abriendo: ${appUrl}`);
    await openInBrowser(appUrl);
  }
};

const waitForBackendHealth = async (
  apiPort: number,
  timeoutMs: number,
): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${apiPort}/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return;
    } catch {
      // Aún levantando NestJS.
    }
    await waitMs(250);
  }
};

const ensureStackStarted = async (
  apiPort: number,
  sessionToken: string,
  onState: (
    state: 'idle' | 'starting' | 'ready' | 'error',
    error?: string | null,
  ) => void,
): Promise<void> => {
  try {
    const statusRes = await fetch(`http://127.0.0.1:${apiPort}/status`, {
      headers: { 'x-kit-token': sessionToken },
      signal: AbortSignal.timeout(10_000),
    });
    if (statusRes.ok) {
      const status = (await statusRes.json()) as { running?: boolean };
      if (status.running) {
        onState('ready', null);
        return;
      }
    }
  } catch {
    // Continuar con intento de inicio.
  }

  onState('starting', null);
  console.log(
    'Stack detenido: iniciando contenedores de Uxideoar automáticamente...',
  );
  try {
    const startRes = await fetch(`http://127.0.0.1:${apiPort}/stack/start`, {
      method: 'POST',
      headers: {
        'x-kit-token': sessionToken,
        'content-type': 'application/json',
      },
      body: '{}',
    });
    if (!startRes.ok) {
      const body = (await startRes.json().catch(() => ({}))) as {
        error?: string;
      };
      const message =
        body.error || `No se pudo iniciar el stack (HTTP ${startRes.status}).`;
      console.error(`Auto-inicio falló: ${message}`);
      onState('error', message);
      return;
    }
    console.log('Stack de Uxideoar iniciado correctamente.');
    onState('ready', null);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error al iniciar el stack.';
    console.error(`Auto-inicio falló: ${message}`);
    onState('error', message);
  }
};

const waitMs = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));
