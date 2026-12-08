#!/usr/bin/env node
/**
 * Keeps the two copies of subtitle-style equal (backend and frontend).
 *   node src/shared/subtitle-style/sync.mjs [other-repo]          rewrite MANIFEST.json and copy here -> other
 *   node src/shared/subtitle-style/sync.mjs --check [other-repo]  fail when a file or the other copy differs
 * Without other-repo it looks for ../uxideoar-frontend or ../uxideoar-backend next to this repo.
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const RELATIVE = join('src', 'shared', 'subtitle-style');
const MANIFEST = 'MANIFEST.json';
/** Code plus the folder's own prettier config, so both repos format the copy the same way. */
const PRETTIER = '.prettierrc.json';
const isShared = name =>
  name === PRETTIER ||
  (name !== MANIFEST && !/\.(spec|test)\.tsx?$/.test(name) && /\.(ts|mjs)$/.test(name));
const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const filesOf = dir => readdirSync(dir).filter(isShared).sort();
const hashesOf = dir =>
  Object.fromEntries(filesOf(dir).map(name => [name, sha256(join(dir, name))]));
const readManifest = dir => {
  const path = join(dir, MANIFEST);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).files : null;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const args = process.argv.slice(2);
const check = args.includes('--check');
const repoRoot = resolve(HERE, '..', '..', '..');
const sibling =
  basename(repoRoot) === 'uxideoar-backend' ? 'uxideoar-frontend' : 'uxideoar-backend';
const otherRoot = resolve(args.find(arg => !arg.startsWith('--')) ?? join(repoRoot, '..', sibling));
const otherDir = join(otherRoot, RELATIVE);
const hasOther = existsSync(otherDir);

const local = hashesOf(HERE);
if (check) {
  const problems = [];
  if (!same(readManifest(HERE), local))
    problems.push(`${MANIFEST} does not match the files in ${HERE}`);
  if (hasOther && !same(hashesOf(otherDir), local))
    problems.push(`the copy in ${otherDir} differs`);
  if (problems.length > 0) {
    console.error(
      `subtitle-style out of sync:\n- ${problems.join('\n- ')}\nRun: node ${join(RELATIVE, 'sync.mjs')}`,
    );
    process.exit(1);
  }
  console.log(
    `subtitle-style in sync (${Object.keys(local).length} files${hasOther ? ', both repos' : ''}).`,
  );
  process.exit(0);
}

const manifest = `${JSON.stringify({ note: 'sha256 of the shared files; edit both copies with sync.mjs', files: local }, null, 2)}\n`;
writeFileSync(join(HERE, MANIFEST), manifest);
if (hasOther) {
  for (const name of filesOf(otherDir)) if (!(name in local)) rmSync(join(otherDir, name));
  for (const name of Object.keys(local)) copyFileSync(join(HERE, name), join(otherDir, name));
  writeFileSync(join(otherDir, MANIFEST), manifest);
}
console.log(
  `subtitle-style: ${Object.keys(local).length} files${hasOther ? ` copied to ${otherDir}` : ' (no other copy found)'}.`,
);
