import { Module } from '@nestjs/common';
import { EnsureKitEnvUseCase } from './application/ensure-kit-env.use-case';
import {
  ReadConfigUseCase,
  UpdateConfigUseCase,
} from './application/config.use-cases';
import { ConfigController } from './presentation/config.controller';

/**
 * Configuración del Kit: `kit.config.json`, `.env` del stack y perfiles.
 * `EnsureKitEnvUseCase` se exporta: `stack` lo usa antes de cada arranque.
 */
@Module({
  controllers: [ConfigController],
  providers: [EnsureKitEnvUseCase, ReadConfigUseCase, UpdateConfigUseCase],
  exports: [EnsureKitEnvUseCase, ReadConfigUseCase],
})
export class ConfigModule {}
