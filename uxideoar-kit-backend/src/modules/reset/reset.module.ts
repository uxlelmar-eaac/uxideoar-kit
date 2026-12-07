import { Module } from '@nestjs/common';
import { ResetDataUseCase } from './application/reset-data.use-case';
import { ResetController } from './presentation/reset.controller';
import { StackModule } from '../stack/stack.module';

/**
 * `reset-data`: borra datos de usuario del producto preservando migraciones,
 * estilos de sistema y (por defecto) el ROOT. Usa `StackStatusReader` del
 * módulo de stack para esperar la salud tras el reinicio.
 */
@Module({
  imports: [StackModule],
  controllers: [ResetController],
  providers: [ResetDataUseCase],
})
export class ResetModule {}
