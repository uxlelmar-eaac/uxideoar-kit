import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  PLATFORM_MODULES,
  effectiveLevel,
  findPlatformModule,
  resolveModuleAccess,
  type ModuleAccessLevel,
  type ModuleGrant,
} from '../domain/platform-module';
import { ModuleGrantRepository } from '../infrastructure/module-grant.repository';

export interface ModuleAccessEntry {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly delegable: boolean;
  readonly level: ModuleAccessLevel;
}

export interface UserAccessView {
  readonly userId: number;
  readonly modules: readonly ModuleAccessEntry[];
  /** What is stored explicitly, so the panel can tell default from chosen. */
  readonly explicitGrants: readonly ModuleGrant[];
}

const LEVEL_ORDER: Record<ModuleAccessLevel, number> = { NONE: 0, USER: 1, ADMIN: 2 };

@Injectable()
export class ModuleAccessService {
  constructor(private readonly repository: ModuleGrantRepository) {}

  /** The catalog resolved for whoever is asking: what their panel may show. */
  async getMyAccess(userId: number, role: string): Promise<readonly ModuleAccessEntry[]> {
    const grants = await this.repository.findByUserId(userId);
    return resolveModuleAccess({ role, grants }).map(({ module, level }) => ({
      id: module.id,
      name: module.name,
      description: module.description,
      delegable: module.delegable,
      level,
    }));
  }

  /** Full picture for one user: effective levels plus what was set on purpose. */
  async getUserAccess(userId: number): Promise<UserAccessView> {
    const user = await this.repository.findUser(userId);
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    const grants = await this.repository.findByUserId(userId);
    return {
      userId,
      modules: await this.getMyAccess(userId, user.role),
      explicitGrants: grants,
    };
  }

  /**
   * Replaces the matrix. Unknown modules and non-delegable ones are rejected
   * instead of silently dropped: a typo in the panel must not look like success.
   */
  async setUserAccess(
    userId: number,
    requested: readonly ModuleGrant[],
    grantedByUserId: number,
    role: string,
  ): Promise<UserAccessView> {
    if (!(await this.repository.findUser(userId))) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    const seen = new Set<string>();
    for (const grant of requested) {
      const platformModule = findPlatformModule(grant.moduleId);
      if (!platformModule) {
        throw new BadRequestException({
          code: 'UNKNOWN_MODULE',
          message: `Unknown module: ${grant.moduleId}`,
        });
      }
      if (!platformModule.delegable) {
        throw new BadRequestException({
          code: 'MODULE_NOT_DELEGABLE',
          message: `Module ${grant.moduleId} can only be held by ROOT`,
        });
      }
      if (seen.has(grant.moduleId)) {
        throw new BadRequestException({
          code: 'DUPLICATE_MODULE',
          message: `Module ${grant.moduleId} appears twice`,
        });
      }
      seen.add(grant.moduleId);
    }

    await this.repository.replaceForUser(userId, requested, grantedByUserId);
    return this.getUserAccess(userId);
  }

  /** Gate used by the modules themselves once they are wired to this system. */
  async hasModuleAccess(
    userId: number,
    role: string,
    moduleId: string,
    minimum: ModuleAccessLevel = 'USER',
  ): Promise<boolean> {
    const grants = await this.repository.findByUserId(userId);
    const level = effectiveLevel(moduleId, { role, grants });
    return LEVEL_ORDER[level] >= LEVEL_ORDER[minimum];
  }

  async assertModuleAccess(
    userId: number,
    role: string,
    moduleId: string,
    minimum: ModuleAccessLevel = 'USER',
  ): Promise<void> {
    if (!(await this.hasModuleAccess(userId, role, moduleId, minimum))) {
      throw new ForbiddenException({
        code: 'MODULE_FORBIDDEN',
        message: `Module ${moduleId} is not available for this user`,
      });
    }
  }

  /** The catalog itself, for grids that do not belong to one user. */
  listCatalog(): typeof PLATFORM_MODULES {
    return PLATFORM_MODULES;
  }
}
