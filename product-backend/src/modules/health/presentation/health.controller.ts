import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../auth/security/decorators/public.decorator';
import { GetHealthStatusUseCase } from '../application/get-health-status.use-case';
import { HealthResponseDto } from '../contracts/health.dto';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly getHealthStatus: GetHealthStatusUseCase) {}

  /**
   * Público: lo consumen el healthcheck de Docker y los balanceadores, que no
   * envían credenciales. `@Public()` lo exime del `APP_GUARD` global (antes se
   * usaba un `HealthPublicGuard` que solo hacía `return true`).
   */
  @Get()
  @Public()
  @ApiOperation({
    summary: 'Estado del servicio y conectividad a la base de datos',
    description:
      'Devuelve 200 si la BD responde y 503 si no, para que Docker y los balanceadores puedan sacar la instancia de rotación.',
  })
  @ApiQuery({
    name: 'detail',
    required: false,
    description: 'Etiqueta opcional (normalizada en sanitization)',
  })
  @ApiResponse({ status: 200, type: HealthResponseDto })
  @ApiResponse({
    status: 503,
    type: HealthResponseDto,
    description: 'Base de datos no accesible',
  })
  async getHealth(
    // `passthrough: true` permite fijar el status y seguir devolviendo el DTO
    // por el pipeline normal de Nest (serialización, interceptores).
    @Res({ passthrough: true }) res: Response,
    @Query('detail') detail?: string,
  ): Promise<HealthResponseDto> {
    const { httpStatus, body } = await this.getHealthStatus.execute({ detail });
    res.status(httpStatus);
    return body;
  }
}
