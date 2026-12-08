import { Module } from '@nestjs/common';
import { NodemailerModule } from '../nodemailer/nodemailer.module';
import { UsersService } from './application/users.service';
import { ChangePasswordUseCase } from './application/use-cases/change-password.use-case';
import { ConfirmEmailVerificationUseCase } from './application/use-cases/confirm-email-verification.use-case';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case';
import { RequestEmailVerificationUseCase } from './application/use-cases/request-email-verification.use-case';
import { UpdateOwnProfileUseCase } from './application/use-cases/update-own-profile.use-case';
import { UsersRepository } from './infrastructure/users.repository';
import { NotificationsIntegration } from './integrations/notifications.integration';
import { UsersController } from './presentation/users.controller';

@Module({
  imports: [NodemailerModule],
  controllers: [UsersController],
  providers: [
    UsersRepository,
    NotificationsIntegration,
    CreateUserUseCase,
    ChangePasswordUseCase,
    RequestEmailVerificationUseCase,
    ConfirmEmailVerificationUseCase,
    UpdateOwnProfileUseCase,
    UsersService,
  ],
  exports: [UsersService, UsersRepository],
})
export class UsersModule {}
