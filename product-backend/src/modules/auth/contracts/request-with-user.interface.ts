import { Request } from 'express';
import { User } from '../../users/domain/user.interface';
import { AuthPayload } from './auth-payload.interface';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: User;
  rememberMe?: boolean;
}

export interface RequestWithUser extends Request {
  user: AuthPayload | LoginResult;
}
