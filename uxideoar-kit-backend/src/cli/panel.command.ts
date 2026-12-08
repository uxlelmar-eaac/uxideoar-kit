import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { productAppUrl } from '../common/domain/product-app-url';
import { openInBrowser } from '../common/infrastructure/browser-open.adapter';
import {
  getSessionToken,
  clearSessionToken,
} from '../common/security/kit-session-token';

/**
 * `uxideoar-kit panel`: API de control (:4080) + UI de configuración local
 * (:3081). Si el stack ya corre, el navegador abre la app del producto
 * (`/app`); si no, abre la configuración local para iniciar el stack.
 * El token `X-Kit-Token` solo lo inyecta el BFF server-side.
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

// Este archivo vive en `src/cli/` (dev) o `dist/cli/` (compilado).
// Dos niveles arriba = raíz del paquete backend (node_modules, package.json).
const packageRoot = path.resolve(__dirname, '..', '..');
const kitRoot = path.resolve(packageRoot, '..');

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
  // Compilado: dist/cli/panel.command.js → dist/main.js (un nivel arriba).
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
  // Desarrollo: `node node_modules/tsx/dist/cli.mjs src/main.ts`.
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

const frontendSpec = (): ChildSpec | null => {
  const port = envPort('KIT_PANEL_PORT', 3081);
  const candidates = [
    process.env.UXIDEOAR_KIT_FRONTEND_SERVER,
    // Paquete release (Next standalone en monorepo pnpm):
    //   <kit>/frontend/uxideoar-kit-frontend/server.js
    path.join(kitRoot, 'frontend', 'uxideoar-kit-frontend', 'server.js'),
    // Variante aplanada (por si el empaquetado reubica server.js).
    path.join(kitRoot, 'frontend', 'server.js'),
    // Desarrollo en el monorepo (hermano de uxideoar-kit-backend).
    path.join(
      kitRoot,
      'uxideoar-kit-frontend',
      '.next',
      'standalone',
      'uxideoar-kit-frontend',
      'server.js',
    ),
    path.join(
      kitRoot,
      'uxideoar-kit-frontend',
      '.next',
      'standalone',
      'server.js',
    ),
  ].filter((candidate): candidate is string => Boolean(candidate));
  const server = candidates.find(candidate => existsSync(candidate));
  if (!server) return null;
  return {
    label: 'Panel web',
    command: process.execPath,
    args: [server],
    cwd: path.dirname(server),
    port,
  };
};

export const runPanel = async (options: { noOpen: boolean }): Promise<void> => {
  const sessionToken = await getSessionToken();
  const children: ChildProcess[] = [];
  let shuttingDown = false;

  const startChild = (spec: ChildSpec): ChildProcess => {
    console.log(`Iniciando ${spec.label} en 127.0.0.1:${spec.port} ...`);
    const child = spawn(spec.command, [...spec.args], {
      shell: false,
      stdio: 'inherit',
      env: {
        ...process.env,
        KIT_SESSION_TOKEN: sessionToken,
        KIT_API_PORT: String(envPort('KIT_API_PORT', 4080)),
        PORT: String(spec.port),
        HOSTNAME: '127.0.0.1',
      },
      cwd: spec.cwd,
    });
    child.on('exit', code => {
      if (code !== null && code !== 0 && !shuttingDown) {
        console.error(`${spec.label} terminó con código ${code}.`);
      }
    });
    return child;
  };

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nCerrando el panel (${signal}) ...`);
    for (const child of children) {
      if (!child.killed) child.kill('SIGTERM');
    }
    void clearSessionToken().finally(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  children.push(startChild(backendSpec()));

  const frontend = frontendSpec();
  if (!frontend) {
    console.error(
      'No se encontró el panel web (uxideoar-kit-frontend). Compílalo con `pnpm build` o instala el paquete completo.',
    );
    for (const child of children) child.kill('SIGTERM');
    process.exit(1);
  }
  children.push(startChild(frontend));

  const configUrl = `http://127.0.0.1:${frontend.port}`;
  console.log(`\nConfiguración local del Kit: ${configUrl}`);
  console.log('Pulsa Ctrl+C para cerrar la configuración local y la API.');
  if (!options.noOpen) {
    await waitMs(1500);
    const openUrl = await resolveBrowserEntryUrl(sessionToken, configUrl);
    console.log(`Abriendo: ${openUrl}`);
    await openInBrowser(openUrl);
  }
};

/** Preferir la app del producto; si el stack está abajo, la config local. */
const resolveBrowserEntryUrl = async (
  sessionToken: string,
  configUrl: string,
): Promise<string> => {
  const apiPort = envPort('KIT_API_PORT', 4080);
  const configStay = `${configUrl.replace(/\/$/, '')}/?stay=1`;
  try {
    const response = await fetch(`http://127.0.0.1:${apiPort}/status`, {
      headers: { 'x-kit-token': sessionToken },
    });
    if (!response.ok) return configStay;
    const status = (await response.json()) as {
      running?: boolean;
      uiUrl?: string;
    };
    if (status.running) return productAppUrl(status.uiUrl);
  } catch {
    // API aún arrancando: cae a configuración local.
  }
  return configStay;
};

const waitMs = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));
