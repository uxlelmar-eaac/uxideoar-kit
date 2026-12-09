import { Module } from '@nestjs/common';
import { DoctorModule } from '../doctor/doctor.module';
import { CloudSyncService } from './application/cloud-sync.service';
import { CloudSyncController } from './presentation/cloud-sync.controller';

@Module({
  imports: [DoctorModule],
  controllers: [CloudSyncController],
  providers: [CloudSyncService],
  exports: [CloudSyncService],
})
export class CloudSyncModule {}
