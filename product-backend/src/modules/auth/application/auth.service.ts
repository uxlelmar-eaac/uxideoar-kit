import { Injectable } from '@nestjs/common';
import type { LoginSessionUser } from '../../users/domain/user.interface';
import { AuthPayload } from '../contracts/auth-payload.interface';
import { RegisterDto } from '../contracts/register.dto';
import { LoginSessionUseCase } from './use-cases/login-session.use-case';
import { RegisterUserUseCase } from './use-cases/register-user.use-case';
import { ResolveSessionFromPayloadUseCase } from './use-cases/resolve-session-from-payload.use-case';
import { ValidateCredentialsUseCase } from './use-cases/validate-credentials.use-case';

@Injectable()
export class AuthService {
  constructor(
    private readonly validateCredentialsUseCase: ValidateCredentialsUseCase,
    private readonly loginSessionUseCase: LoginSessionUseCase,
    private readonly resolveSessionFromPayloadUseCase: ResolveSessionFromPayloadUseCase,
    private readonly registerUserUseCase: RegisterUserUseCase,
  ) {}

  validateUser(
    email: string,
    password: string,
  ): Promise<LoginSessionUser | null> {
    return this.validateCredentialsUseCase.execute(email, password);
  }

  login(user: LoginSessionUser, rememberMe: boolean = false) {
    return this.loginSessionUseCase.execute(user, rememberMe);
  }

  loginFromPayload(authPayload: AuthPayload) {
    return this.resolveSessionFromPayloadUseCase.execute(authPayload);
  }

  register(registerDto: RegisterDto) {
    return this.registerUserUseCase.execute(registerDto);
  }
}
