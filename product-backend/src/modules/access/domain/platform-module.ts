/**
 * Catalog of platform modules and the rule that decides who gets what.
 *
 * Modules are code; grants are data. Adding a module is a deploy, not a
 * migration, and the same catalog feeds the API and the panel.
 */
export type ModuleAccessLevel = 'NONE' | 'USER' | 'ADMIN';

export const MODULE_ACCESS_LEVELS: readonly ModuleAccessLevel[] = ['NONE', 'USER', 'ADMIN'];

export interface PlatformModule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Level someone gets when there is no explicit grant. */
  readonly defaultLevel: ModuleAccessLevel;
  /**
   * Whether ROOT may hand this module out. `false` keeps it root-only: if the
   * permissions module itself were delegable, an ADMIN of it could mint more
   * permission admins and climb.
   */
  readonly delegable: boolean;
}

export const PLATFORM_MODULES: readonly PlatformModule[] = [
  {
    id: 'studio',
    name: 'Estudio de video',
    description: 'Escribir guiones y renderizar videos.',
    // Current behaviour: anyone with a session can already use it.
    defaultLevel: 'USER',
    delegable: true,
  },
  {
    id: 'renders',
    name: 'Catálogo de renders',
    description: 'Ver y abrir lo que ya se renderizó.',
    defaultLevel: 'USER',
    delegable: true,
  },
  {
    id: 'ai',
    name: 'Conexiones de IA',
    description: 'Conectar las llaves propias de cada proveedor de IA.',
    defaultLevel: 'USER',
    delegable: true,
  },
  {
    id: 'assets',
    name: 'Biblioteca',
    description: 'Imágenes propias como fondo de escena.',
    defaultLevel: 'USER',
    delegable: true,
  },
  {
    id: 'users',
    name: 'Usuarios',
    description: 'Administrar cuentas, roles y bloqueos.',
    defaultLevel: 'NONE',
    delegable: true,
  },
  {
    id: 'audit',
    name: 'Auditoría',
    description: 'Consultar el registro de actividad.',
    // The role guard is the coarse gate (ROOT, AUDITOR, LOG_MANAGER). Starting
    // this module at NONE would silently take away a permission they already
    // have; USER keeps it and lets root revoke it per person.
    defaultLevel: 'USER',
    delegable: true,
  },
  {
    id: 'access',
    name: 'Permisos',
    description: 'Asignar módulos a los usuarios.',
    defaultLevel: 'NONE',
    delegable: false,
  },
];

export interface ModuleGrant {
  readonly moduleId: string;
  readonly level: ModuleAccessLevel;
}

export interface ModuleAccessInput {
  readonly role: string;
  readonly grants: readonly ModuleGrant[];
}

export const findPlatformModule = (id: string): PlatformModule | null =>
  PLATFORM_MODULES.find((platformModule) => platformModule.id === id) ?? null;

/**
 * The level that actually applies: ROOT owns everything, a non-delegable
 * module never leaves ROOT, an explicit grant wins over the module default.
 */
export const effectiveLevel = (moduleId: string, input: ModuleAccessInput): ModuleAccessLevel => {
  const platformModule = findPlatformModule(moduleId);
  if (!platformModule) {
    return 'NONE';
  }
  if (input.role === 'ROOT') {
    return 'ADMIN';
  }
  if (!platformModule.delegable) {
    return 'NONE';
  }
  const grant = input.grants.find((candidate) => candidate.moduleId === moduleId);
  return grant ? grant.level : platformModule.defaultLevel;
};

/** The whole catalog resolved for one person: what the panel uses to paint. */
export const resolveModuleAccess = (
  input: ModuleAccessInput,
): ReadonlyArray<{ module: PlatformModule; level: ModuleAccessLevel }> =>
  PLATFORM_MODULES.map((platformModule) => ({
    module: platformModule,
    level: effectiveLevel(platformModule.id, input),
  }));
