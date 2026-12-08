import { Injectable } from '@nestjs/common';
import { ChangePasswordDto } from '../contracts/change-password.dto';
import { CreateUserDto } from '../contracts/create-user.dto';
import { UpdateOwnProfileDto } from '../contracts/update-own-profile.dto';
import { UpdateUserDto } from '../contracts/update-user.dto';
import { UsersRepository } from '../infrastructure/users.repository';
import { ChangePasswordUseCase } from './use-cases/change-password.use-case';
import { ConfirmEmailVerificationUseCase } from './use-cases/confirm-email-verification.use-case';
import { CreateUserUseCase } from './use-cases/create-user.use-case';
import { RequestEmailVerificationUseCase } from './use-cases/request-email-verification.use-case';
import { UpdateOwnProfileUseCase } from './use-cases/update-own-profile.use-case';

/**
 * Fachada estable para el módulo; delega en casos de uso.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly createUserUseCase: CreateUserUseCase,
    private readonly changePasswordUseCase: ChangePasswordUseCase,
    private readonly requestEmailVerificationUseCase: RequestEmailVerificationUseCase,
    private readonly confirmEmailVerificationUseCase: ConfirmEmailVerificationUseCase,
    private readonly updateOwnProfileUseCase: UpdateOwnProfileUseCase,
  ) {}

  createUser(createUserDto: CreateUserDto) {
    return this.createUserUseCase.execute(createUserDto);
  }

  /** Proyección pública (sin `passwordHash` ni campos de bloqueo). */
  findByEmail(email: string) {
    return this.usersRepository.findByEmail(email);
  }

  /** SOLO para validar credenciales: incluye hash y estado de bloqueo. */
  findByEmailForCredentials(email: string) {
    return this.usersRepository.findByEmailForCredentials(email);
  }

  existsByEmailIncludingDeleted(email: string) {
    return this.usersRepository.existsByEmailIncludingDeleted(email);
  }

  findById(id: number) {
    return this.usersRepository.findById(id);
  }

  findAuthContextById(id: number) {
    return this.usersRepository.findAuthContextById(id);
  }

  updateUser(id: number, data: UpdateUserDto) {
    return this.usersRepository.updateUser(id, data);
  }

  /** Actualización self-service: solo username, name y email. */
  updateOwnProfile(id: number, dto: UpdateOwnProfileDto) {
    return this.updateOwnProfileUseCase.execute(id, dto);
  }

  deleteUser(id: number, actorId?: number, reason?: string) {
    return this.usersRepository.deleteUser(id, actorId, reason);
  }

  registerFailedLogin(id: number, maxAttempts: number, lockMs: number) {
    return this.usersRepository.registerFailedLogin(id, maxAttempts, lockMs);
  }

  resetLoginLock(id: number) {
    return this.usersRepository.resetLoginLock(id);
  }

  updatePassword(id: number, changePasswordDto: ChangePasswordDto) {
    return this.changePasswordUseCase.execute(id, changePasswordDto);
  }

  generateEmailVerificationCode(email: string, expiresInMinutes = 15) {
    return this.requestEmailVerificationUseCase.execute(
      email,
      expiresInMinutes,
    );
  }

  validateEmailVerificationCode(email: string, code: string) {
    return this.confirmEmailVerificationUseCase.execute(email, code);
  }
}
