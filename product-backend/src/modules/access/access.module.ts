import { Global, Module } from '@nestjs/common';
import { ModuleAccessService } from './application/module-access.service';
import { ModuleGrantRepository } from './infrastructure/module-grant.repository';
import { AccessController } from './presentation/access.controller';
import { ModuleAccessGuard } from './presentation/module-access.guard';

/**
 * Global on purpose: every module that gates a route with `ModuleAccessGuard`
 * needs the service behind it, and making each one import this module would be
 * pure ceremony.
 */
@Global()
@Module({
  controllers: [AccessController],
  providers: [ModuleAccessService, ModuleGrantRepository, ModuleAccessGuard],
  exports: [ModuleAccessService, ModuleAccessGuard],
})
export class AccessModule {}
