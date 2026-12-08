import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SYSTEM_SUBTITLE_STYLES, buildAss, createFontResolver } from './index';

/**
 * The folder is a byte-for-byte copy of the one in uxideoar-backend. This
 * fails when a file changed without `node src/shared/subtitle-style/sync.mjs`,
 * and, when the backend repo sits next to this one, when the copies differ.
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
const here = resolve(process.cwd(), 'src', 'shared', 'subtitle-style');

describe('subtitle-style copy sync', () => {
  const local = hashesOf(here);

  it('matches its MANIFEST.json', () => {
    const manifest = JSON.parse(readFileSync(join(here, 'MANIFEST.json'), 'utf8')) as {
      files: Record<string, string>;
    };
    expect(local).toEqual(manifest.files);
  });

  it('matches the backend copy when it is checked out next to this repo', () => {
    const repoRoot = process.cwd();
    const other = join(repoRoot, '..', 'uxideoar-backend', 'src', 'shared', 'subtitle-style');
    if (basename(repoRoot) !== 'uxideoar-frontend' || !existsSync(other)) return;
    expect(hashesOf(other)).toEqual(local);
  });

  it('draws every system style in the browser build too', () => {
    for (const system of SYSTEM_SUBTITLE_STYLES) {
      const ass = buildAss({
        canvas: { width: 1080, height: 1920 },
        cues: [{ startMs: 0, endMs: 2000, text: 'Hola mundo' }],
        styles: { s: system.style },
        mainStyleId: 's',
        resolveFont: createFontResolver(),
      });
      expect(ass).toContain('Dialogue:');
    }
  });
});
