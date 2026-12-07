import { Global, Module } from '@nestjs/common';
import { DOCKER_CLI_PORT } from './docker-cli.port';
import { DockerCliAdapter } from './docker-cli.adapter';

/**
 * Infraestructura compartida del Kit (adaptador real de Docker). Un único
 * proveedor tokenizado para que todos los módulos inyecten el mismo puerto.
 */
@Global()
@Module({
  providers: [{ provide: DOCKER_CLI_PORT, useClass: DockerCliAdapter }],
  exports: [DOCKER_CLI_PORT],
})
export class InfrastructureModule {}
