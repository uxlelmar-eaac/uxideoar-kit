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
  ShortcutsService,
  type ApplyShortcutsResultDto,
  type ShortcutsStatusDto,
} from '../application/shortcuts.service';

const applyShortcutsSchema = z.object({
  types: z.array(z.enum(['menu', 'desktop', 'taskbar'])),
});

@ApiTags('shortcuts')
@Controller('shortcuts')
export class ShortcutsController {
  constructor(private readonly shortcuts: ShortcutsService) {}

  @Get()
  @ApiOperation({
    summary: 'Estado actual de los accesos directos del sistema',
  })
  status(): Promise<ShortcutsStatusDto> {
    return this.shortcuts.getStatus();
  }

  @Post()
  @ApiOperation({
    summary: 'Crea o quita accesos directos (menú, escritorio, barra/dock)',
  })
  apply(@Body() body: unknown): Promise<ApplyShortcutsResultDto> {
    const parsed = applyShortcutsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        'Lista de accesos directos inválida (usa: menu, desktop, taskbar).',
      );
    }
    return this.shortcuts.apply(parsed.data.types);
  }
}
