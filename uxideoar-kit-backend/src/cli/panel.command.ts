import { spawn, type ChildProcess } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readKitConfig } from '../common/config/kit-config.store';
import { kitHome } from '../common/config/kit-paths';
import { openInBrowser } from '../common/infrastructure/browser-open.adapter';
import {
  getSessionToken,
  clearSessionToken,
} from '../common/security/kit-session-token';
import { startKitGateway } from '../gateway/kit-gateway.server';

/**
 * `uxideoar-kit panel` / `uxideoar-kit open`:
 * Levanta la API de control (:4080) y el gateway único en
 * `http://127.0.0.1:<KIT_UI_PORT>` (3080). Por defecto corre en segundo plano
 * para que no quede ninguna terminal abierta (ideal al abrir desde escritorio o
 * menú de aplicaciones). Si ya está activo, solo abre la pestaña en `/app`.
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

const panelPidFile = (): string => path.join(kitHome(), '.panel.pid');

const panelLogFile = (): string => path.join(kitHome(), 'logs', 'panel.log');

const cliEntrySpec = (): { command: string; args: string[] } => {
  const compiledCli = path.join(__dirname, '..', 'cli.js');
  if (existsSync(compiledCli)) {
    return { command: process.execPath, args: [compiledCli] };
  }
  const tsxCli = path.join(
    packageRoot,
    'node_modules',
    'tsx',
    'dist',
    'cli.mjs',
  );
  const sourceCli = path.join(__dirname, '..', 'cli.ts');
  if (existsSync(tsxCli) && existsSync(sourceCli)) {
    return { command: process.execPath, args: [tsxCli, sourceCli] };
  }
  return { command: process.execPath, args: [process.argv[1]] };
};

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

const isGatewayAlive = async (publicPort: number): Promise<boolean> => {
  try {
    const res = await fetch(
      `http://127.0.0.1:${publicPort}/_kit-gateway/health`,
      { signal: AbortSignal.timeout(1200) },
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { gateway?: string };
    return body.gateway === 'ok';
  } catch {
    return false;
  }
};

const waitForGatewayReady = async (
  publicPort: number,
  timeoutMs: number,
): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isGatewayAlive(publicPort)) return true;
    await waitMs(250);
  }
  return false;
};

export const stopPanelDaemon = async (): Promise<boolean> => {
  const pidPath = panelPidFile();
  let raw: string;
  try {
    raw = await readFile(pidPath, 'utf8');
  } catch {
    return false;
  }
  const pid = Number(raw.trim());
  if (!Number.isInteger(pid) || pid <= 0) {
    await unlink(pidPath).catch(() => undefined);
    return false;
  }
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    await unlink(pidPath).catch(() => undefined);
    return false;
  }
  await unlink(pidPath).catch(() => undefined);
  return true;
};

export const runPanel = async (options: {
  noOpen: boolean;
  foreground?: boolean;
}): Promise<void> => {
  const config = await readKitConfig();
  const apiPort = envPort('KIT_API_PORT', 4080);
  const publicPort = envPort('KIT_UI_PORT', config.uiPort || 3080);
  const frontendInternalPort = envPort('KIT_FRONTEND_INTERNAL_PORT', 3082);
  const bindHost = process.env.KIT_BIND_HOST || config.bindHost || '127.0.0.1';
  const appUrl = `http://${bindHost === '0.0.0.0' ? '127.0.0.1' : bindHost}:${publicPort}/app`;

  // Si ya hay una instancia activa en el puerto del gateway, solo abrimos la app.
  if (await isGatewayAlive(publicPort)) {
    console.log(`Uxideoar ya está activo en: ${appUrl}`);
    if (!options.noOpen) {
      await openInBrowser(appUrl);
    }
    return;
  }

  // Modo segundo plano (predeterminado): despega el servicio local para que no
  // quede ninguna terminal abierta al lanzar desde escritorio o menú de apps.
  const runInBackground =
    !options.foreground && process.env.UXIDEOAR_KIT_DAEMON !== '1';
  if (runInBackground) {
    const logPath = panelLogFile();
    mkdirSync(path.dirname(logPath), { recursive: true });
    const logFd = openSync(logPath, 'a');
    const entry = cliEntrySpec();
    const daemon = spawn(
      entry.command,
      [...entry.args, 'panel', '--foreground', '--no-open'],
      {
        detached: true,
        shell: false,
        stdio: ['ignore', logFd, logFd],
        windowsHide: true,
        cwd: packageRoot,
        env: {
          ...process.env,
          UXIDEOAR_KIT_DAEMON: '1',
        },
      },
    );
    daemon.unref();
    closeSync(logFd);

    const ready = await waitForGatewayReady(publicPort, 20_000);
    if (!ready) {
      console.error(
        `El servicio local tardó demasiado en responder. Revisa el registro en: ${logPath}`,
      );
      process.exit(1);
    }

    console.log(`Uxideoar iniciado en segundo plano: ${appUrl}`);
    if (!options.noOpen) {
      await openInBrowser(appUrl);
    }
    return;
  }

  const sessionToken = await getSessionToken();
  const children: ChildProcess[] = [];
  let shuttingDown = false;

  const spec = backendSpec();
  console.log(`Iniciando ${spec.label} en 127.0.0.1:${spec.port} ...`);
  const backendChild = spawn(spec.command, [...spec.args], {
    shell: false,
    stdio: 'inherit',
    windowsHide: true,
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

  mkdirSync(kitHome(), { recursive: true });
  await writeFile(panelPidFile(), `${process.pid}\n`, 'utf8').catch(
    () => undefined,
  );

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
        void unlink(panelPidFile())
          .catch(() => undefined)
          .finally(() => {
            void clearSessionToken().finally(() => process.exit(0));
          });
      });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  console.log(`\nUxideoar disponible en: ${appUrl}`);
  console.log(
    'La configuración del motor local vive dentro de la app (sección "Motor local").',
  );
  if (process.env.UXIDEOAR_KIT_DAEMON !== '1') {
    console.log('Pulsa Ctrl+C para cerrar el servicio local.');
  }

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
    state: 'idle' | 'starting' | 'ready' | 'error' | 'auth_required',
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

  try {
    const cloudRes = await fetch(`http://127.0.0.1:${apiPort}/cloud/status`, {
      headers: { 'x-kit-token': sessionToken },
      signal: AbortSignal.timeout(5_000),
    });
    if (cloudRes.ok) {
      const cloud = (await cloudRes.json()) as {
        kitMode?: string;
        linked?: boolean;
      };
      if (cloud.kitMode === 'cloud-agent' && !cloud.linked) {
        console.log(
          'Kit aún no vinculado: inicia sesión en la pantalla local para activar el motor.',
        );
        onState('auth_required', null);
        return;
      }
    }
  } catch {
    // Continuar con intento de inicio si la comprobación de nube falla.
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
