import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UpdateOwnProfileDto } from '../../contracts/update-own-profile.dto';
import { UsersRepository } from '../../infrastructure/users.repository';
import { normalizeEmailForLookup } from '../../sanitization/normalize-email';

/**
 * Actualización self-service del perfil. Solo admite los campos que el propio
 * usuario puede cambiar: nunca `role`, `plan` ni `passwordHash`.
 */
@Injectable()
export class UpdateOwnProfileUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: number, dto: UpdateOwnProfileDto) {
    const current = await this.usersRepository.findById(id);
    if (!current) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const nextEmail = dto.email
      ? normalizeEmailForLookup(dto.email)
      : undefined;
    const emailChanged = !!nextEmail && nextEmail !== current.email;

    if (emailChanged) {
      const taken =
        await this.usersRepository.existsByEmailIncludingDeleted(nextEmail);
      if (taken) {
        throw new ConflictException('El email ya está en uso');
      }
    }

    return await this.usersRepository.updateUser(id, {
      username: dto.username,
      name: dto.name,
      email: emailChanged ? nextEmail : undefined,
      // Cambiar de email invalida la verificación previa.
      isEmailVerified: emailChanged ? false : undefined,
    });
  }
}
