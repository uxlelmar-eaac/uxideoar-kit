import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  formatBackupId,
  isValidBackupId,
  verifyChecksums,
  writeChecksums,
} from './backup-files';

describe('backup-files', () => {
  describe('formato del id (anti path-traversal)', () => {
    it('acepta YYYYMMDDTHHMMSSZ y nada más', () => {
      expect(isValidBackupId('20261207T103000Z')).toBe(true);
      expect(isValidBackupId('../20261207T103000Z')).toBe(false);
      expect(isValidBackupId('20261207T103000Z/../../etc')).toBe(false);
      expect(isValidBackupId('random')).toBe(false);
      expect(isValidBackupId('2026-12-07T10:30:00Z')).toBe(false);
    });

    it('formatBackupId produce un id válido', () => {
      const id = formatBackupId(new Date('2026-12-07T10:30:00.000Z'));
      expect(id).toBe('20261207T103000Z');
      expect(isValidBackupId(id)).toBe(true);
    });
  });

  describe('checksums SHA-256', () => {
    let dir: string;

    beforeEach(async () => {
      dir = await mkdtemp(path.join(tmpdir(), 'kit-backup-'));
    });

    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('verifica un respaldo íntegro', async () => {
      await writeFile(path.join(dir, 'database.dump'), 'contenido-de-prueba');
      await writeFile(path.join(dir, 'assets.tar.gz'), 'otros-bytes');
      await writeChecksums(dir, ['database.dump', 'assets.tar.gz']);

      const check = await verifyChecksums(dir);
      expect(check.ok).toBe(true);
      expect(check.problems).toEqual([]);
    });

    it('detecta un archivo alterado y uno faltante', async () => {
      await writeFile(path.join(dir, 'database.dump'), 'contenido-de-prueba');
      await writeChecksums(dir, ['database.dump']);

      await writeFile(path.join(dir, 'database.dump'), 'contenido-ALTERADO');
      const altered = await verifyChecksums(dir);
      expect(altered.ok).toBe(false);
      expect(altered.problems[0]).toContain('SHA-256');

      await rm(path.join(dir, 'database.dump'));
      const missing = await verifyChecksums(dir);
      expect(missing.ok).toBe(false);
      expect(missing.problems[0]).toContain('Falta');
    });

    it('falla sin SHA256SUMS', async () => {
      const check = await verifyChecksums(dir);
      expect(check.ok).toBe(false);
      expect(check.problems[0]).toContain('SHA256SUMS');
    });

    it('falla con archivos vacíos (dump de 0 bytes nunca es válido)', async () => {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, 'database.dump'), '');
      await writeChecksums(dir, ['database.dump']);
      const check = await verifyChecksums(dir);
      expect(check.ok).toBe(false);
      expect(check.problems[0]).toContain('vacío');
    });
  });
});
