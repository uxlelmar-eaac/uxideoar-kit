import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { BCRYPT_ROUNDS } from '../../../../common/domain/password-policy';
import { normalizeEmailForLookup } from '../../../users/sanitization/normalize-email';
import { RegisterDto } from '../../contracts/register.dto';
import { UsersIntegration } from '../../integrations/users.integration';
import { LoginSessionUseCase } from './login-session.use-case';

@Injectable()
export class RegisterUserUseCase {
  constructor(
    private readonly usersIntegration: UsersIntegration,
    private readonly loginSession: LoginSessionUseCase,
  ) {}

  async execute(registerDto: RegisterDto) {
    const email = normalizeEmailForLookup(registerDto.email);

    // Comprobación de duplicados INCLUYENDO los borrados lógicamente: con
    // `findByEmail` (que filtra borrados) un re-registro con el email de una
    // cuenta en papelera acababa secuestrándola.
    const exists =
      await this.usersIntegration.existsByEmailIncludingDeleted(email);
    if (exists) {
      throw new ConflictException('El email ya está registrado');
    }

    const passwordHash = await bcrypt.hash(registerDto.password, BCRYPT_ROUNDS);
    const { password: _password, ...userData } = registerDto;
    const user = await this.usersIntegration.createUser({
      ...userData,
      email,
      passwordHash,
      role: 'CLIENT',
    });
    return this.loginSession.execute(user, false);
  }
}
