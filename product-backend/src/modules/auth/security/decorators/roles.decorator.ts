import { SetMetadata, applyDecorators } from '@nestjs/common';
import { UserRole } from '../../domain/user-role.type';

export const ROLES_KEY = 'roles';

export function Roles(...roles: UserRole[]) {
  return applyDecorators(SetMetadata(ROLES_KEY, roles));
}
