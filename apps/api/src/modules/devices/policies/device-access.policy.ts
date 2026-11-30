import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@mobiguard/shared-types';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DeviceEntity } from '../entities/device.entity';

const READ_PRIVILEGED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
  UserRole.SUPPORT_OPERATOR,
]);

const MANAGE_PRIVILEGED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN,
]);

@Injectable()
export class DeviceAccessPolicy {
  isSupportOrAdmin(role: UserRole): boolean {
    return READ_PRIVILEGED_ROLES.has(role);
  }

  isAdmin(role: UserRole): boolean {
    return MANAGE_PRIVILEGED_ROLES.has(role);
  }

  assertCanRead(actor: AuthenticatedUser, device: DeviceEntity): void {
    if (device.ownerUserId === actor.sub || this.isSupportOrAdmin(actor.role)) {
      return;
    }
    throw new ForbiddenException('You do not have permission to access this device');
  }

  assertCanManage(actor: AuthenticatedUser, device: DeviceEntity): void {
    if (device.ownerUserId === actor.sub || this.isAdmin(actor.role)) {
      return;
    }
    throw new ForbiddenException('You do not have permission to manage this device');
  }
}
