/**
 * Empaquetado multiplataforma del Uxideoar Kit (en TypeScript, se ejecuta con
 * tsx). Genera en `release/` un paquete autocontenido por SO:
 *
 *   uxideoar-kit-<version>-linux-amd64.tar.gz
 *   uxideoar-kit-<version>-linux-arm64.tar.gz
 *   uxideoar-kit-<version>-darwin-amd64.tar.gz
 *   uxideoar-kit-<version>-darwin-arm64.tar.gz
 *   uxideoar-kit-<version>-win-x64.zip
 *
 * Cada paquete incluye: runtime Node 24 embebido (opcional, `--embed-node`),
 * `backend/dist` + `node_modules` de producción (pnpm deploy), el frontend
 * standalone (con `.next/static` y `public`), `compose.kit.yml`,
 * `.env.kit.example`, un launcher mínimo y el `README.md`. Al final emite
 * `SHA256SUMS` con los hashes de todos los artefactos.
 *
 * Uso:
 *   pnpm package:release -- --target current
 *   pnpm package:release -- --target linux-arm64 --embed-node
 *   pnpm package:release -- --all
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  cp,
  mkdir,
  readFile,
  readlink,
  readdir,
  rename,
  rm,
  stat,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

/** `pnpm` en Windows es `pnpm.cmd`; spawn sin shell no lo resuelve. */
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

/**
 * El standalone de Next en monorepo deja symlinks ABSOLUTOS al path del
 * builder (p. ej. `/home/runner/work/.../.next/standalone/...`). Tras copiar
 * el árbol al paquete, se reescriben como relativos al destino.
 */
const rewriteAbsoluteSymlinks = async (
  destRoot: string,
  sourceRoot: string,
): Promise<number> => {
  const sourceResolved = path.resolve(sourceRoot);
  const destResolved = path.resolve(destRoot);
  let fixed = 0;

  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.isSymbolicLink()) continue;
      const target = await readlink(full);
      if (!path.isAbsolute(target)) continue;
      const targetResolved = path.resolve(target);
      let suffix: string | null = null;
      if (targetResolved.startsWith(`${sourceResolved}${path.sep}`)) {
        suffix = targetResolved.slice(sourceResolved.length + 1);
      } else {
        const marker = `${path.sep}.next${path.sep}standalone${path.sep}`;
        const idx = targetResolved.indexOf(marker);
        if (idx >= 0) {
          suffix = targetResolved.slice(idx + marker.length);
        }
      }
      if (!suffix) continue;
      const newAbs = path.join(destResolved, suffix);
      const newRel = path.relative(path.dirname(full), newAbs);
      await unlink(full);
      await symlink(newRel, full);
      fixed += 1;
    }
  };

  await walk(destResolved);
  return fixed;
};

const ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const STAGE_DIR = path.join(RELEASE_DIR, 'stage');
const BACKEND_PKG = path.join(ROOT, 'uxideoar-kit-backend');
const FRONTEND_PKG = path.join(ROOT, 'uxideoar-kit-frontend');
const EMBED_NODE_VERSION = 'v24.19.0';

interface Target {
  readonly os: 'linux' | 'darwin' | 'win';
  readonly arch: 'x64' | 'arm64';
  /** Sufijo del artefacto publicado (coincide con docs e install.sh). */
  readonly suffix: string;
  readonly nodeArch: string;
  readonly archiveExt: '.tar.gz' | '.zip';
}

const TARGETS: Record<string, Target> = {
  'linux-amd64': {
    os: 'linux',
    arch: 'x64',
    suffix: 'linux-amd64',
    nodeArch: 'x64',
    archiveExt: '.tar.gz',
  },
  'linux-arm64': {
    os: 'linux',
    arch: 'arm64',
    suffix: 'linux-arm64',
    nodeArch: 'arm64',
    archiveExt: '.tar.gz',
  },
  'darwin-amd64': {
    os: 'darwin',
    arch: 'x64',
    suffix: 'darwin-amd64',
    nodeArch: 'x64',
    archiveExt: '.tar.gz',
  },
  'darwin-arm64': {
    os: 'darwin',
    arch: 'arm64',
    suffix: 'darwin-arm64',
    nodeArch: 'arm64',
    archiveExt: '.tar.gz',
  },
  'win-x64': {
    os: 'win',
    arch: 'x64',
    suffix: 'win-x64',
    nodeArch: 'x64',
    archiveExt: '.zip',
  },
};

const run = async (command: string, args: readonly string[], cwd: string): Promise<void> => {
  const result = await new Promise<{ code: number; stderr: string }>((resolve) => {
    const child = spawn(command, [...args], { shell: false, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error: Error) => resolve({ code: -1, stderr: error.message }));
    child.on('close', (code) => resolve({ code: code ?? -1, stderr }));
  });
  if (result.code !== 0) {
    throw new Error(`${command} ${args.join(' ')} falló en ${cwd}:\n${result.stderr}`);
  }
};

const hostTarget = (): Target => {
  const key =
    process.platform === 'win32'
      ? 'win-x64'
      : `${process.platform}-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`;
  const target = TARGETS[key];
  if (!target) throw new Error(`Plataforma anfitriona no soportada: ${key}`);
  return target;
};

/** Descarga y descomprime el runtime oficial de Node para el destino. */
const embedNodeRuntime = async (target: Target, pkgDir: string): Promise<string> => {
  const runtimeDir = path.join(pkgDir, 'runtime');
  await mkdir(runtimeDir, { recursive: true });
  const archiveName = `node-${EMBED_NODE_VERSION}-${target.os}-${target.nodeArch}.${
    target.os === 'win' ? 'zip' : 'tar.gz'
  }`;
  const url = `https://nodejs.org/dist/${EMBED_NODE_VERSION}/${archiveName}`;
  const archivePath = path.join(STAGE_DIR, archiveName);
  if (!(await exists(archivePath))) {
    console.log(`Descargando runtime Node ${EMBED_NODE_VERSION} (${target.os}-${target.nodeArch}) ...`);
    const response = await fetch(url);
    if (!response.ok || !response.body) {
      throw new Error(`No se pudo descargar ${url} (HTTP ${response.status})`);
    }
    await writeFile(archivePath, Buffer.from(await response.arrayBuffer()));
  }
  if (target.os === 'win') {
    // El runtime de Node para Windows es un .zip: tar no lo lee.
    await run('python3', ['-I', '-m', 'zipfile', '-e', archivePath, runtimeDir], ROOT);
  } else {
    await run('tar', ['-xf', archivePath, '-C', runtimeDir], ROOT);
  }
  // El tarball trae node-<v>-<os>-<arch>/{bin/node,...}: nos quedamos con su contenido.
  const extracted = (await readdir(runtimeDir)).find((name) =>
    name.startsWith(`node-${EMBED_NODE_VERSION}`),
  );
  if (!extracted) throw new Error('El runtime de Node no se descomprimió como se esperaba.');
  const inner = path.join(runtimeDir, extracted);
  const dest = path.join(runtimeDir, 'dist');
  await rm(dest, { recursive: true, force: true });
  await rename(inner, dest);
  return dest;
};

const exists = async (target: string): Promise<boolean> => {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
};

const sha256File = async (filePath: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('data', (chunk: Buffer) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });

const packageTarget = async (
  target: Target,
  options: { embedNode: boolean },
): Promise<string> => {
  const version = (JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8')) as {
    version: string;
  }).version;
  const pkgName = `uxideoar-kit-${version}-${target.suffix}`;
  const pkgDir = path.join(STAGE_DIR, pkgName);
  await rm(pkgDir, { recursive: true, force: true });
  await mkdir(pkgDir, { recursive: true });

  // 1. Backend: instalación de producción autocontenida con `pnpm deploy`.
  console.log(`[${pkgName}] Empaquetando backend (pnpm deploy --prod) ...`);
  const backendDir = path.join(pkgDir, 'backend');
  await run(
    PNPM,
    [
      '--filter',
      'uxideoar-kit-backend',
      'deploy',
      '--prod',
      '--ignore-scripts',
      backendDir,
    ],
    ROOT,
  );
  await rm(path.join(backendDir, 'src'), { recursive: true, force: true });

  // 2. Frontend: standalone + static + public.
  // En monorepo pnpm el standalone anida `uxideoar-kit-frontend/server.js` y
  // puede dejar symlinks ABSOLUTOS al path del builder: se reescriben a
  // relativos. No usar `dereference` (rompe la resolución de deps de Next).
  console.log(`[${pkgName}] Empaquetando frontend (standalone) ...`);
  const standalone = path.join(FRONTEND_PKG, '.next', 'standalone');
  if (!(await exists(standalone))) {
    throw new Error('Falta el build del frontend: ejecuta `pnpm build` primero.');
  }
  const frontendDir = path.join(pkgDir, 'frontend');
  await cp(standalone, frontendDir, { recursive: true });
  const rewritten = await rewriteAbsoluteSymlinks(frontendDir, standalone);
  if (rewritten > 0) {
    console.log(`[${pkgName}] Symlinks absolutos reescritos: ${rewritten}`);
  }
  const nestedApp = path.join(frontendDir, 'uxideoar-kit-frontend');
  const appRoot = (await exists(path.join(nestedApp, 'server.js')))
    ? nestedApp
    : frontendDir;
  await mkdir(path.join(appRoot, '.next'), { recursive: true });
  await cp(path.join(FRONTEND_PKG, '.next', 'static'), path.join(appRoot, '.next', 'static'), {
    recursive: true,
  });
  const publicDir = path.join(FRONTEND_PKG, 'public');
  if (await exists(publicDir)) {
    await cp(publicDir, path.join(appRoot, 'public'), { recursive: true });
  }

  // 3. Compose, plantilla de entorno, docs y launcher.
  await cp(path.join(ROOT, 'compose.kit.yml'), path.join(pkgDir, 'compose.kit.yml'));
  await cp(path.join(ROOT, '.env.kit.example'), path.join(pkgDir, '.env.kit.example'));
  await cp(path.join(ROOT, 'README.md'), path.join(pkgDir, 'README.md'));
  const docsDir = path.join(pkgDir, 'docs');
  await mkdir(docsDir, { recursive: true });
  await cp(path.join(ROOT, 'docs'), docsDir, { recursive: true });

  if (options.embedNode) {
    const nodeDist = await embedNodeRuntime(target, pkgDir);
    // tarball POSIX: <node-v...>/bin/node; zip de Windows: <node-v...>/node.exe.
    const relativeNode =
      target.os === 'win'
        ? path.join('runtime', 'dist', 'node.exe')
        : path.join('runtime', 'dist', 'bin', 'node');
    console.log(`[${pkgName}] Runtime embebido en ${relativeNode}`);
    await writeLauncher(pkgDir, target, relativeNode, nodeDist);
  } else {
    await writeLauncher(pkgDir, target, 'node', null);
  }

  // 4. Compresión.
  console.log(`[${pkgName}] Comprimiendo (${target.archiveExt}) ...`);
  const archivePath = path.join(RELEASE_DIR, `${pkgName}${target.archiveExt}`);
  await rm(archivePath, { force: true });
  if (target.archiveExt === '.tar.gz') {
    await run('tar', ['-czf', archivePath, '-C', STAGE_DIR, pkgName], ROOT);
  } else {
    await run(
      'python3',
      ['-I', '-m', 'zipfile', '-c', archivePath, path.join(STAGE_DIR, pkgName)],
      ROOT,
    );
  }
  await rm(pkgDir, { recursive: true, force: true });
  return archivePath;
};

/** Launcher mínimo: usa el runtime embebido si existe; si no, `node` del PATH. */
const writeLauncher = async (
  pkgDir: string,
  target: Target,
  nodeCommand: string,
  nodeDist: string | null,
): Promise<void> => {
  if (nodeDist && target.os !== 'win') {
    await chmodExecutable(path.join(nodeDist, 'bin', 'node'));
  }
  if (target.os === 'win') {
    // Runtime relativo al propio launcher: %KIT_DIR% lo resuelve siempre.
    const nodePath = nodeCommand.includes('runtime') ? `%KIT_DIR%${nodeCommand}` : nodeCommand;
    await writeFile(
      path.join(pkgDir, 'uxideoar-kit.cmd'),
      `@echo off\r\nREM Launcher del Uxideoar Kit: ejecuta la CLI sin requerir Node instalado.\r\nset "KIT_DIR=%~dp0"\r\n"${nodePath}" "%KIT_DIR%backend\\dist\\cli.js" %*\r\n`,
      'utf8',
    );
    return;
  }
  const nodePath = nodeCommand.includes('runtime') ? `"\$DIR/${nodeCommand}"` : `"${nodeCommand}"`;
  await writeFile(
    path.join(pkgDir, 'uxideoar-kit'),
    `#!/bin/sh\n# Launcher del Uxideoar Kit: ejecuta la CLI sin requerir Node instalado.\nDIR="$(cd "$(dirname "$0")" && pwd)"\nexec ${nodePath} "\$DIR/backend/dist/cli.js" "\$@"\n`,
    { mode: 0o755 },
  );
  await chmodExecutable(path.join(pkgDir, 'uxideoar-kit'));
};

const chmodExecutable = async (filePath: string): Promise<void> => {
  if (process.platform === 'win32') return;
  await run('chmod', ['+x', filePath], ROOT);
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const targetArg = readOption(args, '--target');
  const embedNode = args.includes('--embed-node');
  const all = args.includes('--all');

  console.log('Compilando backend y frontend del Kit ...');
  await run(PNPM, ['-r', 'build'], ROOT);

  await rm(STAGE_DIR, { recursive: true, force: true });
  await mkdir(RELEASE_DIR, { recursive: true });
  await mkdir(STAGE_DIR, { recursive: true });

  const targets = all
    ? Object.values(TARGETS)
    : [resolveTarget(targetArg)];

  const artifacts: string[] = [];
  for (const target of targets) {
    artifacts.push(await packageTarget(target, { embedNode }));
  }

  // SHA256SUMS cubre TODOS los artefactos presentes en release/ (así, compilar
  // un target suelto después de --all no deja un archivo de hashes incompleto).
  const presentes = (await readdir(RELEASE_DIR))
    .filter((name) => /^uxideoar-kit-.*\.(tar\.gz|zip)$/.test(name))
    .sort();
  const checksums: string[] = [];
  for (const name of presentes) {
    checksums.push(`${await sha256File(path.join(RELEASE_DIR, name))}  ${name}`);
  }
  await writeFile(
    path.join(RELEASE_DIR, 'SHA256SUMS'),
    `${checksums.join('\n')}\n`,
    'utf8',
  );
  console.log(`\nPaquetes listos en ${RELEASE_DIR}:\n  ${artifacts.map((a) => path.basename(a)).join('\n  ')}`);
  await rm(STAGE_DIR, { recursive: true, force: true });
};

const failTarget = (name: string): never => {
  throw new Error(
    `Target desconocido: ${name}. Válidos: ${Object.keys(TARGETS).join(', ')}, current, --all`,
  );
};

/** `current` (o nada) = la plataforma anfitriona; si no, un target del catálogo. */
const resolveTarget = (name?: string): Target => {
  if (!name || name === 'current') return hostTarget();
  return TARGETS[name] ?? failTarget(name);
};

const readOption = (args: readonly string[], flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
