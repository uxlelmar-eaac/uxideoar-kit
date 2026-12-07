import { Module } from '@nestjs/common';
import { BackupUseCases } from './application/backup.use-cases';
import { RestoreBackupUseCase } from './application/restore-backup.use-case';
import { BackupController } from './presentation/backup.controller';

/** Respaldo y restauración con verificación SHA-256 (pg_dump + tar). */
@Module({
  controllers: [BackupController],
  providers: [BackupUseCases, RestoreBackupUseCase],
})
export class BackupModule {}
