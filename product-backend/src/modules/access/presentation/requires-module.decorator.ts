import { SetMetadata } from '@nestjs/common';
import type { ModuleAccessLevel } from '../domain/platform-module';

export const REQUIRES_MODULE_KEY = 'requiresModule';

export interface RequiresModuleMetadata {
  readonly moduleId: string;
  readonly minimum: ModuleAccessLevel;
}

/**
 * Declares which platform module a route belongs to. The guard reads it; a
 * handler without it keeps behaving exactly as before.
 */
export const RequiresModule = (moduleId: string, minimum: ModuleAccessLevel = 'USER') =>
  SetMetadata(REQUIRES_MODULE_KEY, { moduleId, minimum } satisfies RequiresModuleMetadata);
