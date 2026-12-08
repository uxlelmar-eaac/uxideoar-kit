import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

/**
 * The folder is a byte-for-byte copy of the one in uxideoar-frontend. This
 * fails when a file changed without `node src/shared/subtitle-style/sync.mjs`,
 * and, when the frontend repo sits next to this one, when the copies differ.
 */
const isShared = (name: string) =>
  name === '.prettierrc.json' ||
  (name !== 'MANIFEST.json' && !/\.(spec|test)\.tsx?$/.test(name) && /\.(ts|mjs)$/.test(name));
const hashesOf = (dir: string) =>
  Object.fromEntries(
    readdirSync(dir)
      .filter(isShared)
      .sort()
      .map(name => [
        name,
        createHash('sha256')
          .update(readFileSync(join(dir, name)))
          .digest('hex'),
      ]),
  );

describe('subtitle-style copy sync', () => {
  const here = __dirname;
  const local = hashesOf(here);

  it('matches its MANIFEST.json', () => {
    const manifest = JSON.parse(readFileSync(join(here, 'MANIFEST.json'), 'utf8')) as {
      files: Record<string, string>;
    };
    expect(local).toEqual(manifest.files);
  });

  it('matches the frontend copy when it is checked out next to this repo', () => {
    const repoRoot = resolve(here, '..', '..', '..');
    const other = join(repoRoot, '..', 'uxideoar-frontend', 'src', 'shared', 'subtitle-style');
    if (basename(repoRoot) !== 'uxideoar-backend' || !existsSync(other)) return;
    expect(hashesOf(other)).toEqual(local);
  });
});
