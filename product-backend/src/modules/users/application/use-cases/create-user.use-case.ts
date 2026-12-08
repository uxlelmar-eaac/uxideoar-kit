import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  BCRYPT_ROUNDS,
  looksLikeBcryptHash,
} from '../../../../common/domain/password-policy';
import { CreateUserDto } from '../../contracts/create-user.dto';
import { resolvePlanOnCreate } from '../../domain/user-plan.defaults';
import { UsersRepository } from '../../infrastructure/users.repository';
import { normalizeEmailForLookup } from '../../sanitization/normalize-email';

@Injectable()
export class CreateUserUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(createUserDto: CreateUserDto) {
    createUserDto.email = normalizeEmailForLookup(createUserDto.email);

    // Un alta NUNCA reactiva una cuenta borrada ni le reescribe el hash: eso
    // permitía secuestrar la cuenta de alguien que se había dado de baja.
    // La reactivación es una operación explícita y exclusiva de ROOT
    // (`POST /root/users/:id/restore`).
    const exists = await this.usersRepository.existsByEmailIncludingDeleted(
      createUserDto.email,
    );
    if (exists) {
      throw new ConflictException('El email ya está registrado');
    }

    createUserDto.passwordHash = await this.normalizePasswordHash(
      createUserDto.passwordHash,
    );
    createUserDto.plan = resolvePlanOnCreate(createUserDto.plan);
    return await this.usersRepository.createUser(createUserDto);
  }

  private async normalizePasswordHash(passwordHash?: string) {
    if (!passwordHash) return passwordHash;
    if (looksLikeBcryptHash(passwordHash)) return passwordHash;
    return bcrypt.hash(passwordHash, BCRYPT_ROUNDS);
  }
}
