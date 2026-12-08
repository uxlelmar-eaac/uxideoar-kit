import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const put = vi.fn();

vi.mock('@/common/api/HttpClient', () => ({
  httpClient: {
    get: (...args: unknown[]) => get(...args),
    put: (...args: unknown[]) => put(...args),
  },
}));

import { getUserAccess, getMyModules, setUserAccess } from './module-access.api';

const view = {
  userId: 7,
  modules: [
    {
      id: 'studio',
      name: 'Estudio de video',
      description: 'Renderizar videos.',
      delegable: true,
      level: 'USER' as const,
    },
  ],
  explicitGrants: [{ moduleId: 'studio', level: 'USER' as const }],
};

describe('module-access.api', () => {
  beforeEach(() => {
    get.mockReset();
    put.mockReset();
  });

  it('reads the catalog from the backend', async () => {
    get.mockResolvedValue([]);

    await getMyModules();

    expect(get).toHaveBeenCalledWith('/access/modules');
  });

  it('reads one user matrix by id', async () => {
    get.mockResolvedValue(view);

    await expect(getUserAccess(7)).resolves.toEqual(view);
    expect(get).toHaveBeenCalledWith('/access/users/7');
  });

  it('saves the matrix as a full replacement', async () => {
    put.mockResolvedValue(view);

    await setUserAccess(7, [{ moduleId: 'studio', level: 'ADMIN' }]);

    expect(put).toHaveBeenCalledWith('/access/users/7', {
      grants: [{ moduleId: 'studio', level: 'ADMIN' }],
    });
  });
});
