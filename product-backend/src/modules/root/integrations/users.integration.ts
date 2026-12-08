import { Injectable } from '@nestjs/common';
import { ChangePasswordDto } from '../../users/contracts/change-password.dto';
import { CreateUserDto } from '../../users/contracts/create-user.dto';
import { UpdateUserDto } from '../../users/contracts/update-user.dto';
import { UsersService } from '../../users/application/users.service';

/**
 * Ventanilla única Root → Users. `RootService` no debe importar `UsersService` directamente.
 */
@Injectable()
export class UsersIntegration {
  constructor(private readonly usersService: UsersService) {}

  createUser(dto: CreateUserDto) {
    return this.usersService.createUser(dto);
  }

  updateUser(id: number, dto: UpdateUserDto) {
    return this.usersService.updateUser(id, dto);
  }

  updatePassword(id: number, dto: ChangePasswordDto) {
    return this.usersService.updatePassword(id, dto);
  }
}
