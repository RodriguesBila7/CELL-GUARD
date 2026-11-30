import { ForbiddenException } from '@nestjs/common';
import { UserRole, UserStatus } from '@mobiguard/shared-types';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DeviceEntity } from '../entities/device.entity';
import { DeviceAccessPolicy } from '../policies/device-access.policy';

describe('DeviceAccessPolicy', () => {
  const policy = new DeviceAccessPolicy();
  const device = { id: 'dev-1', ownerUserId: 'owner-1' } as DeviceEntity;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };
  const otherOwner: AuthenticatedUser = {
    sub: 'owner-2',
    phoneNumber: '+258849999999',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };
  const support: AuthenticatedUser = {
    sub: 'support-1',
    phoneNumber: '+258840000001',
    role: UserRole.SUPPORT_OPERATOR,
    status: UserStatus.ACTIVE,
  };

  it('allows owner to read and manage own device', () => {
    expect(() => policy.assertCanRead(owner, device)).not.toThrow();
    expect(() => policy.assertCanManage(owner, device)).not.toThrow();
  });

  it('blocks another owner from reading or managing device', () => {
    expect(() => policy.assertCanRead(otherOwner, device)).toThrow(
      ForbiddenException,
    );
    expect(() => policy.assertCanManage(otherOwner, device)).toThrow(
      ForbiddenException,
    );
  });

  it('allows support operator to read device but blocks management', () => {
    expect(() => policy.assertCanRead(support, device)).not.toThrow();
    expect(() => policy.assertCanManage(support, device)).toThrow(
      ForbiddenException,
    );
  });
});
