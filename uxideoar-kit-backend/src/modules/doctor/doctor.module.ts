import { Module } from '@nestjs/common';
import { RunDoctorUseCase } from './application/run-doctor.use-case';
import {
  DoctorController,
  KitHealthController,
} from './presentation/doctor.controller';

/**
 * Módulo de diagnóstico y salud propia. `GET /health` vive aquí porque es la
 * única ruta pública de la API de control. Docker llega del módulo global de
 * infraestructura.
 */
@Module({
  controllers: [DoctorController, KitHealthController],
  providers: [RunDoctorUseCase],
  exports: [RunDoctorUseCase],
})
export class DoctorModule {}
