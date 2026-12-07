import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ConfigDto, UpdateConfigDto } from '../contracts/config.dto';
import {
  ReadConfigUseCase,
  UpdateConfigUseCase,
} from '../application/config.use-cases';

/** Configuración del Kit: cero secretos en las respuestas. */
@Controller('config')
@ApiTags('config')
export class ConfigController {
  constructor(
    private readonly readConfig: ReadConfigUseCase,
    private readonly updateConfig: UpdateConfigUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: ConfigDto })
  async read(): Promise<ConfigDto> {
    return this.readConfig.execute();
  }

  @Patch()
  @ApiOkResponse({ type: ConfigDto })
  async update(@Body() patch: UpdateConfigDto): Promise<ConfigDto> {
    return this.updateConfig.execute(patch);
  }
}
