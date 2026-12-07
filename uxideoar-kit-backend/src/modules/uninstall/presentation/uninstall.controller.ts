import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UninstallUseCase } from '../application/uninstall.use-case';

/** `POST /uninstall`: exige escribir «DESINSTALAR». */
@Controller()
@ApiTags('uninstall')
export class UninstallController {
  constructor(private readonly uninstallUseCase: UninstallUseCase) {}

  @Post('uninstall')
  async uninstall(
    @Body()
    body: {
      confirmPhrase?: string;
      purgeData?: boolean;
      purgeImages?: boolean;
    },
  ) {
    if (body?.confirmPhrase !== 'DESINSTALAR') {
      throw new BadRequestException(
        'Frase de confirmación incorrecta: escribe exactamente «DESINSTALAR».',
      );
    }
    return this.uninstallUseCase.execute({
      purgeData: body?.purgeData === true,
      purgeImages: body?.purgeImages === true,
    });
  }
}
