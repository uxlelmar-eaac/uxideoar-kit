import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { InfrastructureModule } from './common/infrastructure/infrastructure.module';
import { KitTokenGuard } from './common/security/kit-token.guard';
import { ConfigModule } from './modules/config/config.module';
import { DoctorModule } from './modules/doctor/doctor.module';
import { StackModule } from './modules/stack/stack.module';
import { BackupModule } from './modules/backup/backup.module';
import { CloudSyncModule } from './modules/cloud-sync/cloud-sync.module';
import { ResetModule } from './modules/reset/reset.module';
import { ShortcutsModule } from './modules/shortcuts/shortcuts.module';
import { UninstallModule } from './modules/uninstall/uninstall.module';

/**
 * API local de control del Kit. Todo behind `KitTokenGuard` (global) salvo
 * `GET /health`. Solo escucha en 127.0.0.1.
 */
@Module({
  imports: [
    InfrastructureModule,
    DoctorModule,
    ConfigModule,
    CloudSyncModule,
    StackModule,
    BackupModule,
    ResetModule,
    ShortcutsModule,
    UninstallModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: KitTokenGuard }],
})
export class AppModule {}
