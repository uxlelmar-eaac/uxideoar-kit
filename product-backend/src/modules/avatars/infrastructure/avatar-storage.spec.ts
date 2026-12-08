import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AvatarStoragePathError,
  copyAvatarDir,
  removeAvatarDir,
  resolveAvatarFile,
  safeShotFileName,
  writeAvatarFile,
} from './avatar-storage';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('avatar storage', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'avatars-'));
    process.env.AVATARS_STORAGE_DIR = root;
  });
  afterEach(async () => {
    delete process.env.AVATARS_STORAGE_DIR;
    await rm(root, { recursive: true, force: true });
  });

  it('never resolves outside the avatar folder', () => {
    expect(() => resolveAvatarFile(A, '../x.png')).toThrow(
      AvatarStoragePathError,
    );
    expect(() => resolveAvatarFile('../etc', 'x.png')).toThrow(
      AvatarStoragePathError,
    );
    expect(resolveAvatarFile(A, 'frontal.v1.png')).toBe(
      join(root, A, 'frontal.v1.png'),
    );
    expect(safeShotFileName('custom-2', 3)).toBe('custom-2.v3.png');
  });

  it('copies and removes the whole folder', async () => {
    await writeAvatarFile(A, 'frontal.v1.png', Buffer.from('png'));
    await copyAvatarDir(A, B);
    expect((await readFile(join(root, B, 'frontal.v1.png'))).toString()).toBe(
      'png',
    );
    await removeAvatarDir(A);
    await expect(stat(join(root, A))).rejects.toThrow();
  });
});
