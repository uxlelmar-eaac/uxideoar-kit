import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CloudSyncService,
  type CloudSyncStatusDto,
} from '../application/cloud-sync.service';

const startPairingSchema = z.object({
  cloudApiUrl: z.string().trim().min(8).max(300).optional(),
  deviceName: z.string().trim().max(80).optional(),
});

const exchangePairingSchema = z.object({
  cloudApiUrl: z.string().trim().min(8).max(300).optional(),
  code: z.string().trim().min(4).max(20),
});

@ApiTags('cloud-sync')
@Controller('cloud')
export class CloudSyncController {
  constructor(private readonly sync: CloudSyncService) {}

  @Get('status')
  @ApiOperation({
    summary: 'Estado de vinculación, versión y sincronización con la nube',
  })
  status(): Promise<CloudSyncStatusDto> {
    return this.sync.getStatus();
  }

  @Post('verify-session')
  @ApiOperation({
    summary:
      'Valida la sesión activa contra la nube y sincroniza políticas/dominios',
  })
  verifySession() {
    return this.sync.verifySession();
  }

  @Post('pair/start')
  @ApiOperation({
    summary:
      'Genera un código corto y URL 1-Click para vincular este Kit en la nube',
  })
  startPairing(@Body() body: unknown) {
    const parsed = startPairingSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException('Parámetros de emparejamiento inválidos.');
    }
    return this.sync.startPairing(parsed.data);
  }

  @Post('pair/exchange')
  @ApiOperation({
    summary: 'Canjea el código aprobado en la web por un token de dispositivo',
  })
  exchangePairing(@Body() body: unknown) {
    const parsed = exchangePairingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Código o URL de la nube inválidos.');
    }
    return this.sync.exchangePairing(parsed.data);
  }

  @Post('unlink')
  @ApiOperation({ summary: 'Desvincula este Kit de la cuenta en la nube' })
  unlink() {
    return this.sync.unlink();
  }

  @Post('sync-capabilities')
  @ApiOperation({
    summary: 'Reporta el hardware detectado y perfiles activos a la nube',
  })
  syncCapabilities() {
    return this.sync.syncCapabilities();
  }
}
