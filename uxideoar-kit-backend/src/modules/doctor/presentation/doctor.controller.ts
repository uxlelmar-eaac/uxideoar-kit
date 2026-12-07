import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/security/kit-token.guard';
import { RunDoctorUseCase } from '../application/run-doctor.use-case';
import { DoctorReportDto } from '../contracts/doctor.dto';

/** Diagnóstico del equipo: prerequisitos de Docker, puertos, disco y `.env`. */
@Controller('doctor')
@ApiTags('doctor')
export class DoctorController {
  constructor(private readonly runDoctor: RunDoctorUseCase) {}

  @Get()
  @ApiOkResponse({ type: DoctorReportDto })
  async report(): Promise<DoctorReportDto> {
    return this.runDoctor.execute();
  }
}

/** Salud propia de la API de control (pública, sin X-Kit-Token). */
@Controller('health')
@ApiTags('health')
export class KitHealthController {
  @Get()
  @Public()
  status(): { status: string; version: string; uptimeSec: number } {
    return {
      status: 'ok',
      version: process.env.KIT_VERSION ?? '0.1.0',
      uptimeSec: Math.round(process.uptime()),
    };
  }
}
