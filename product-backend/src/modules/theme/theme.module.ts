import { Module } from '@nestjs/common';
import { ThemeController } from './presentation/theme.controller';
import { ThemeService } from './application/theme.service';

/**
 * Módulo de configuración de tema (colores) por usuario.
 * PrismaService está disponible globalmente (PrismaModule es @Global()).
 */
@Module({
  controllers: [ThemeController],
  providers: [ThemeService],
})
export class ThemeModule {}
