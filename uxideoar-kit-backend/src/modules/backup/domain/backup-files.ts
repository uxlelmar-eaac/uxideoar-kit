import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Integridad de respaldos 100% en Node `crypto`: SHA-256 de cada archivo y
 * `SHA256SUMS` en el formato estándar `<hash>  <nombre>`.
 */

/** Nombre de respaldo: `20261207T103000Z` (mismo formato que valida restore). */
export const BACKUP_ID_PATTERN = /^\d{8}T\d{6}Z$/;

export const formatBackupId = (date = new Date()): string =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

export const isValidBackupId = (id: string): boolean =>
  BACKUP_ID_PATTERN.test(id);

/** SHA-256 en streaming (los dumps pueden pesar gigas). */
export const sha256File = (filePath: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });

export interface ChecksumEntry {
  readonly file: string;
  readonly hash: string;
}

export const writeChecksums = async (
  dir: string,
  files: readonly string[],
): Promise<void> => {
  const lines: string[] = [];
  for (const file of files) {
    const hash = await sha256File(join(dir, file));
    lines.push(`${hash}  ${file}`);
  }
  await writeFile(join(dir, 'SHA256SUMS'), `${lines.join('\n')}\n`, 'utf8');
};

/** Verifica `SHA256SUMS` contra los archivos presentes; lista los faltantes. */
export const verifyChecksums = async (
  dir: string,
): Promise<{ ok: boolean; problems: string[] }> => {
  const problems: string[] = [];
  let expected: ChecksumEntry[] = [];
  try {
    const text = await readFile(join(dir, 'SHA256SUMS'), 'utf8');
    expected = text
      .split('\n')
      .filter(line => line.trim())
      .map(line => {
        const [hash, file] = line.split(/\s{2}/);
        return { hash: hash ?? '', file: file ?? '' };
      });
  } catch {
    return {
      ok: false,
      problems: ['Falta el archivo SHA256SUMS del respaldo.'],
    };
  }
  for (const entry of expected) {
    const target = join(dir, entry.file);
    try {
      const info = await stat(target);
      if (info.size === 0) problems.push(`${entry.file} está vacío.`);
      const hash = await sha256File(target);
      if (hash !== entry.hash) {
        problems.push(
          `${entry.file} no coincide con su SHA-256 (respaldo corrupto).`,
        );
      }
    } catch {
      problems.push(`Falta ${entry.file} en el respaldo.`);
    }
  }
  return { ok: problems.length === 0, problems };
};

/** Archivos de datos presentes en el respaldo (dump + tars, sin SHA256SUMS). */
export const listBackupFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir);
  return entries
    .filter(name => name !== 'SHA256SUMS' && name !== 'metadata.json')
    .sort();
};
