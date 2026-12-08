import type { LoginSessionUser, User } from '../../users/domain/user.interface';

export type PublicSessionUser = {
  id: number;
  uuid: string;
  name: string | null;
  email: string;
  username: string | null;
  role: User['role'];
  isEmailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function toPublicSessionUser(user: LoginSessionUser): PublicSessionUser {
  return {
    id: user.id,
    uuid: user.uuid,
    name: user.username,
    email: user.email,
    username: user.username,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
