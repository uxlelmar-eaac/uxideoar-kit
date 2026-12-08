import {
  MiddlewareConsumer,
  Module,
  NestModule,
  forwardRef,
} from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { AuthService } from './application/auth.service';
import { LoginSessionUseCase } from './application/use-cases/login-session.use-case';
import { RegisterUserUseCase } from './application/use-cases/register-user.use-case';
import { ResolveSessionFromPayloadUseCase } from './application/use-cases/resolve-session-from-payload.use-case';
import { ValidateCredentialsUseCase } from './application/use-cases/validate-credentials.use-case';
import { AuthController } from './presentation/auth.controller';
import { LocalStrategy } from './security/strategies/local.strategy';
import { JwtStrategy } from './security/strategies/jwt.strategy';
import { JwtAuthGuard } from './security/guards/jwt-auth.guard';
import { RolesGuard } from './security/guards/roles.guard';
import { TokenService } from './infrastructure/token.service';
import { LocalAuthGuard } from './security/guards/local-auth.guard';
import { UsersIntegration } from './integrations/users.integration';
import { KitLocalIdentityMiddleware } from './security/kit-local-identity.middleware';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({}),
    UsersModule,
    forwardRef(() => AuditModule),
  ],
  controllers: [AuthController],
  providers: [
    UsersIntegration,
    KitLocalIdentityMiddleware,
    TokenService,
    ValidateCredentialsUseCase,
    LoginSessionUseCase,
    ResolveSessionFromPayloadUseCase,
    RegisterUserUseCase,
    AuthService,
    LocalStrategy,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    LocalAuthGuard,
  ],
  exports: [
    AuthService,
    TokenService,
    JwtAuthGuard,
    RolesGuard,
    LocalAuthGuard,
  ],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(KitLocalIdentityMiddleware).forRoutes('*');
  }
}
