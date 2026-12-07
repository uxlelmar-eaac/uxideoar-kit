import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ResetDataUseCase } from '../application/reset-data.use-case';
import { RESET_CONFIRM_PHRASE } from '../domain/reset-sql';

/**
 * `POST /reset-data`: exige escribir exactamente «BORRAR DATOS». La UI añade
 * su propio modal con la misma frase y la elección de conservar el ROOT.
 */
@Controller()
@ApiTags('reset')
export class ResetController {
  constructor(private readonly resetData: ResetDataUseCase) {}

  @Post('reset-data')
  async reset(
    @Body() body: { confirmPhrase?: string; keepRootUser?: boolean },
  ) {
    if (body?.confirmPhrase !== RESET_CONFIRM_PHRASE) {
      throw new BadRequestException(
        `Frase de confirmación incorrecta: escribe exactamente «${RESET_CONFIRM_PHRASE}».`,
      );
    }
    return this.resetData.execute(body?.keepRootUser !== false);
  }
}
