/**
 * Instalador del Uxideoar Kit desde el código fuente (estilo asistente del
 * pack uxyngraphar: muestra el plan antes de escribir y es idempotente).
 *
 * Uso (desde la raíz de este monorepo, con Node >= 24 y pnpm):
 *
 *   pnpm install
 *   pnpm build
 *   pnpm install:kit
 *
 * Qué hace:
 *  1. Compila backend y frontend si falta el build (`dist` / `standalone`).
 *  2. Ejecuta `uxideoar-kit doctor` con la CLI compilada; si falta un
 *     prerequisito requerido, aborta con el remedio (código de salida 2).
 *  3. Copia `compose.kit.yml` y `.env.kit.example` al directorio de datos del
 *     Kit (`~/.uxideoar-kit` o `%APPDATA%\UxideoarKit`) para que Compose
 *     siempre ejecute esa copia.
 *  4. Coloca el comando `uxideoar-kit` en el PATH del usuario:
 *     - Linux/macOS: `~/.local/bin/uxideoar-kit` (avisa si no está en PATH).
 *     - Windows: `%APPDATA%\UxideoarKit\uxideoar-kit.cmd` (sin toques al
 *       registro; avisa de la carpeta para añadir al PATH).
 *  5. Imprime los siguientes pasos (`uxideoar-kit panel`).
 *
 * Para usuarios finales sin Node: usar el paquete de `release/` (trae runtime
 * de Node embebido y su propio launcher).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chmodSync, copyFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const BACKEND_CLI = path.join(ROOT, 'uxideoar-kit-backend', 'dist', 'cli.js');
const FRONTEND_SERVER = path.join(
  ROOT,
  'uxideoar-kit-frontend',
  '.next',
  'standalone',
  'server.js',
);
const BIN_DIR_POSIX = path.join(os.homedir(), '.local', 'bin');

/** Directorio de datos del Kit (misma regla que `kit-paths.ts`). */
const kitHome = (): string => {
  const override = process.env.UXIDEOAR_KIT_HOME?.trim();
  if (override) return path.resolve(override);
  if (process.platform === 'win32') {
    return path.join(
      process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'),
      'UxideoarKit',
    );
  }
  return path.join(os.homedir(), '.uxideoar-kit');
};

const run = (command: string, args: readonly string[]): Promise<number> =>
  new Promise((resolve) => {
    const child = spawn(command, [...args], {
      shell: false,
      stdio: 'inherit',
      cwd: ROOT,
    });
    child.on('error', (error: Error) => {
      console.error(`No se pudo ejecutar ${command}: ${error.message}`);
      resolve(-1);
    });
    child.on('close', (code) => resolve(code ?? -1));
  });

const cliJson = (args: readonly string[]): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BACKEND_CLI, ...args], {
      shell: false,
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      const jsonStart = stdout.indexOf('{');
      if (code !== 0 || jsonStart < 0) {
        reject(new Error(`uxideoar-kit ${args.join(' ')} falló (código ${code}).`));
        return;
      }
      resolve(JSON.parse(stdout.slice(jsonStart)));
    });
  });

const main = async (): Promise<void> => {
  console.log('== Instalador del Uxideoar Kit ==\n');
  console.log('Este asistente va a:');
  console.log('  1. Compilar backend y frontend (si falta el build).');
  console.log('  2. Comprobar prerequisitos con `uxideoar-kit doctor`.');
  console.log(`  3. Copiar compose.kit.yml a ${kitHome()}`);
  console.log(
    `  4. Instalar el comando "uxideoar-kit" en ${
      process.platform === 'win32' ? kitHome() : BIN_DIR_POSIX
    }.`,
  );
  console.log('No toca nada más: los datos del producto nacen al arrancar.\n');

  if (!existsSync(BACKEND_CLI) || !existsSync(FRONTEND_SERVER)) {
    console.log('Compilando backend y frontend del Kit ...');
    const code = await run('pnpm', ['build']);
    if (code !== 0) {
      console.error('El build falló; revisa los errores de arriba.');
      process.exit(1);
    }
  }

  console.log('\nComprobando prerequisitos ...\n');
  const code = await run(process.execPath, [BACKEND_CLI, 'doctor']);
  if (code === 2) {
    console.error(
      '\nFaltan prerequisitos requeridos; corrígelos y vuelve a ejecutar el instalador.',
    );
    process.exit(2);
  }

  mkdirSync(kitHome(), { recursive: true });
  copyFileSync(path.join(ROOT, 'compose.kit.yml'), path.join(kitHome(), 'compose.kit.yml'));
  copyFileSync(
    path.join(ROOT, '.env.kit.example'),
    path.join(kitHome(), '.env.kit.example'),
  );

  if (process.platform === 'win32') {
    const cmdPath = path.join(kitHome(), 'uxideoar-kit.cmd');
    writeFileSync(
      cmdPath,
      `@echo off\r\nREM Comando del Uxideoar Kit (instalado por instalar-kit.ts)\r\nnode "${BACKEND_CLI}" %*\r\n`,
    );
    console.log(`\nComando instalado en: ${cmdPath}`);
    console.log('Añade esa carpeta al PATH para usar "uxideoar-kit" desde cualquier terminal.');
  } else {
    const launcher = path.join(BIN_DIR_POSIX, 'uxideoar-kit');
    mkdirSync(BIN_DIR_POSIX, { recursive: true });
    writeFileSync(
      launcher,
      `#!/bin/sh\n# Comando del Uxideoar Kit (instalado por instalar-kit.ts)\nexec ${JSON.stringify(
        process.execPath,
      )} ${JSON.stringify(BACKEND_CLI)} "$@"\n`,
    );
    chmodSync(launcher, 0o755);
    console.log(`\nComando instalado en: ${launcher}`);
    if (!process.env.PATH?.split(':').includes(BIN_DIR_POSIX)) {
      console.log(`Añade al PATH si falta: export PATH="$PATH:${BIN_DIR_POSIX}"`);
    }
  }

  console.log('\nListo. Siguientes pasos:');
  console.log('  1. uxideoar-kit panel   # abre el panel web (127.0.0.1:3081)');
  console.log('  2. Pulsa "Iniciar Uxideoar" y guarda las credenciales del ROOT');
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
