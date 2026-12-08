import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { NodemailerModule } from '../nodemailer/nodemailer.module';
import { UsersModule } from '../users/users.module';
import { RootAuditService } from './application/root.audit.service';
import { RootExportUsecase } from './application/root.export.usecase';
import { RootPasswordUsecase } from './application/root.password.usecase';
import { RootPurgeUsecase } from './application/root.purge.usecase';
import { RootService } from './application/root.service';
import { RootUsersUsecase } from './application/root.users.usecase';
import { RootNotificationsIntegration } from './integrations/notifications.integration';
import { UsersIntegration } from './integrations/users.integration';
import { PreparationFactsProbe } from './infrastructure/preparation-facts.probe';
import { PreparationInstaller } from './infrastructure/preparation-installer';
import { PreparationPlatformProbe } from './infrastructure/preparation-platform.probe';
import { RootRepository } from './infrastructure/root.repository';
import { RootPreparationController } from './presentation/root-preparation.controller';
import { RootController } from './presentation/root.controller';

@Module({
  // `AuditModule` exporta `StructuredAuditLogger`: el panel ROOT audita todas
  // sus acciones sensibles (cambio de rol, actualización, borrado, purga, export).
  imports: [UsersModule, AuthModule, AuditModule, NodemailerModule],
  controllers: [RootController, RootPreparationController],
  providers: [
    RootService,
    RootUsersUsecase,
    RootPurgeUsecase,
    RootPasswordUsecase,
    RootExportUsecase,
    RootAuditService,
    RootRepository,
    UsersIntegration,
    RootNotificationsIntegration,
    PreparationFactsProbe,
    PreparationPlatformProbe,
    PreparationInstaller,
  ],
  exports: [RootService],
})
export class RootModule {}
