import { Module } from '@nestjs/common';
import { UninstallUseCase } from './application/uninstall.use-case';
import { UninstallController } from './presentation/uninstall.controller';

/** Desinstalación: contenedores, y opcionalmente volúmenes/datos e imágenes. */
@Module({
  controllers: [UninstallController],
  providers: [UninstallUseCase],
})
export class UninstallModule {}
