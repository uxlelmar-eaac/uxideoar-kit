/**
 * Copies JASSUB's worker (bundled with its imports), its wasm workers and its
 * wasm files to `public/jassub/`. The preview passes these URLs to JASSUB:
 * bundler-made workers (Turbopack in dev) can lose JASSUB's first message, so
 * the worker is served as one plain ES module instead. Runs before dev and build.
 */
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = dirname(require.resolve('jassub'));
const version = JSON.parse(readFileSync(join(dist, '..', 'package.json'), 'utf8')).version;
const out = join(root, 'public', 'jassub');
const stamp = join(out, 'VERSION');

if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === version) {
  console.log(`jassub ${version} already in public/jassub`);
} else {
  mkdirSync(out, { recursive: true });
  await build({
    entryPoints: [join(dist, 'worker', 'worker.js')],
    outfile: join(out, 'worker.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'eof',
    logLevel: 'warning',
  });
  for (const file of [
    'jassub-worker.js',
    'jassub-worker.wasm',
    'jassub-worker-modern.js',
    'jassub-worker-modern.wasm',
  ]) {
    copyFileSync(join(dist, 'wasm', file), join(out, file));
  }
  copyFileSync(join(dist, '..', 'LICENSE'), join(out, 'LICENSE'));
  writeFileSync(stamp, `${version}\n`);
  console.log(`jassub ${version} copied to public/jassub`);
}
