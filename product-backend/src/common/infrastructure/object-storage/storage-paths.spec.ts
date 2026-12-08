import { join } from 'node:path';
import {
  assetsDir,
  avatarsDir,
  rendersDir,
  storageLocalRoot,
  studioDir,
} from './storage-paths';

describe('storage-paths', () => {
  const previous = {
    STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR,
    ASSETS_DIR: process.env.ASSETS_DIR,
    AVATARS_STORAGE_DIR: process.env.AVATARS_STORAGE_DIR,
    RENDER_WORKSPACE_DIR: process.env.RENDER_WORKSPACE_DIR,
    STUDIO_STORAGE_DIR: process.env.STUDIO_STORAGE_DIR,
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('cuelga assets/avatars/renders/studio de una sola raíz', () => {
    delete process.env.STORAGE_LOCAL_DIR;
    delete process.env.ASSETS_DIR;
    delete process.env.AVATARS_STORAGE_DIR;
    delete process.env.RENDER_WORKSPACE_DIR;
    delete process.env.STUDIO_STORAGE_DIR;

    const root = storageLocalRoot();
    expect(root.endsWith(join('var', 'media'))).toBe(true);
    expect(assetsDir()).toBe(join(root, 'assets'));
    expect(avatarsDir()).toBe(join(root, 'avatars'));
    expect(rendersDir()).toBe(join(root, 'renders'));
    expect(studioDir()).toBe(join(root, 'studio'));
  });
});
