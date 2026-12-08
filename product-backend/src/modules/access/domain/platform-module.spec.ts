import {
  MODULE_ACCESS_LEVELS,
  PLATFORM_MODULES,
  effectiveLevel,
  findPlatformModule,
  resolveModuleAccess,
} from './platform-module';

const noGrants = { grants: [] as const };

describe('platform module catalog', () => {
  it('has unique ids and a usable description for every module', () => {
    const ids = PLATFORM_MODULES.map((platformModule) => platformModule.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const platformModule of PLATFORM_MODULES) {
      expect(platformModule.name.length).toBeGreaterThan(0);
      expect(platformModule.description.length).toBeGreaterThan(0);
      expect(MODULE_ACCESS_LEVELS).toContain(platformModule.defaultLevel);
    }
  });

  it('keeps the permissions module out of reach of anyone but ROOT', () => {
    const permissions = findPlatformModule('access');

    expect(permissions?.delegable).toBe(false);
    expect(
      effectiveLevel('access', {
        role: 'ADMIN',
        grants: [{ moduleId: 'access', level: 'ADMIN' }],
      }),
    ).toBe('NONE');
  });

  it('does not change what already worked: studio and renders stay open', () => {
    expect(effectiveLevel('studio', { role: 'CLIENT', ...noGrants })).toBe('USER');
    expect(effectiveLevel('renders', { role: 'MANAGER', ...noGrants })).toBe('USER');
    expect(effectiveLevel('users', { role: 'CLIENT', ...noGrants })).toBe('NONE');
  });
});

describe('effectiveLevel', () => {
  it('gives ROOT ADMIN everywhere, even against an explicit NONE', () => {
    for (const platformModule of PLATFORM_MODULES) {
      expect(
        effectiveLevel(platformModule.id, {
          role: 'ROOT',
          grants: [{ moduleId: platformModule.id, level: 'NONE' }],
        }),
      ).toBe('ADMIN');
    }
  });

  it('lets an explicit grant win over the module default', () => {
    expect(
      effectiveLevel('users', { role: 'ADMIN', grants: [{ moduleId: 'users', level: 'ADMIN' }] }),
    ).toBe('ADMIN');
    expect(
      effectiveLevel('studio', { role: 'ADMIN', grants: [{ moduleId: 'studio', level: 'NONE' }] }),
    ).toBe('NONE');
  });

  it('answers NONE for a module that is not in the catalog', () => {
    expect(effectiveLevel('no-existe', { role: 'ROOT', ...noGrants })).toBe('NONE');
  });
});

describe('resolveModuleAccess', () => {
  it('returns one entry per module, in catalog order', () => {
    const matrix = resolveModuleAccess({ role: 'CLIENT', ...noGrants });

    expect(matrix).toHaveLength(PLATFORM_MODULES.length);
    expect(matrix.map((entry) => entry.module.id)).toEqual(
      PLATFORM_MODULES.map((platformModule) => platformModule.id),
    );
  });

  it('shows a normal user what they actually get', () => {
    const matrix = resolveModuleAccess({ role: 'CLIENT', ...noGrants });
    const byId = Object.fromEntries(matrix.map((entry) => [entry.module.id, entry.level]));

    expect(byId.studio).toBe('USER');
    expect(byId.users).toBe('NONE');
    expect(byId.access).toBe('NONE');
  });
});
