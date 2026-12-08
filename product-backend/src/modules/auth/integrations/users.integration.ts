import { Injectable } from '@nestjs/common';
import { CreateUserDto } from '../../users/contracts/create-user.dto';
import { UpdateUserDto } from '../../users/contracts/update-user.dto';
import { UsersService } from '../../users/application/users.service';

/**
 * Ventanilla auth → users. `AuthService` no importa `UsersService` directamente.
 */
@Injectable()
export class UsersIntegration {
  constructor(private readonly usersService: UsersService) {}

  /** Proyección pública: nunca incluye `passwordHash`. */
  findByEmail(email: string) {
    return this.usersService.findByEmail(email);
  }

  /** SOLO para validar credenciales de login: incluye hash y estado de bloqueo. */
  findByEmailForCredentials(email: string) {
    return this.usersService.findByEmailForCredentials(email);
  }

  /** Comprobación de duplicados incluyendo cuentas borradas lógicamente. */
  existsByEmailIncludingDeleted(email: string) {
    return this.usersService.existsByEmailIncludingDeleted(email);
  }

  findById(id: number) {
    return this.usersService.findById(id);
  }

  /** Contexto mínimo (rol autoritativo + bloqueo) para validar cada petición. */
  findAuthContextById(id: number) {
    return this.usersService.findAuthContextById(id);
  }

  updateUser(id: number, data: UpdateUserDto) {
    return this.usersService.updateUser(id, data);
  }

  createUser(dto: CreateUserDto) {
    return this.usersService.createUser(dto);
  }

  registerFailedLogin(id: number, maxAttempts: number, lockMs: number) {
    return this.usersService.registerFailedLogin(id, maxAttempts, lockMs);
  }

  resetLoginLock(id: number) {
    return this.usersService.resetLoginLock(id);
  }
}
