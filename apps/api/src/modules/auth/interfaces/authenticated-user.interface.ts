import { UserRole, UserStatus } from '@mobiguard/shared-types';

export interface AuthenticatedUser {
  sub: string;
  phoneNumber: string;
  role: UserRole;
  status: UserStatus;
}

export interface AccessTokenPayload extends AuthenticatedUser {
  tokenType: 'access';
}
