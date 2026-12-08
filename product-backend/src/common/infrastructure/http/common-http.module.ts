import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { RequestContextMiddleware } from './request-context.middleware';

/**
 * Infraestructura HTTP transversal.
 *
 * Importar este módulo en `AppModule` es suficiente para activar la correlación
 * de peticiones (`x-request-id`) en TODAS las rutas: Nest aplica el `configure()`
 * de cualquier módulo presente en el grafo.
 *
 *   // app.module.ts
 *   import { CommonHttpModule } from './common/infrastructure/http';
 *   imports: [ CommonHttpModule, ... ]
 */
@Module({
  providers: [RequestContextMiddleware],
  exports: [RequestContextMiddleware],
})
export class CommonHttpModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
