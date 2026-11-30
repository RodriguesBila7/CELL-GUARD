import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole, UserStatus } from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { UserEntity } from '../entities/user.entity';
import { UsersRepository } from '../users.repository';
import { UsersService } from '../users.service';

describe('UsersService', () => {
  let usersRepository: jest.Mocked<UsersRepository>;
  let auditService: jest.Mocked<AuditService>;
  let usersService: UsersService;

  const baseUser: UserEntity = {
    id: 'user-1',
    fullName: 'Ana Mondlane',
    phoneNumber: '+258841234567',
    email: 'ana@example.mz',
    passwordHash: 'secret-hash',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
    phoneVerifiedAt: new Date(),
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    usersRepository = {
      findById: jest.fn(),
      findByPhone: jest.fn(),
      findByPhoneWithPassword: jest.fn(),
      findByEmail: jest.fn(),
      createAndSave: jest.fn(),
      markPhoneVerified: jest.fn(),
      updateLastLogin: jest.fn(),
      updatePasswordHash: jest.fn(),
      updateProfile: jest.fn(),
      updateRole: jest.fn(),
      findPaginated: jest.fn(),
    } as unknown as jest.Mocked<UsersRepository>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    usersService = new UsersService(usersRepository, auditService);
  });

  it('returns user DTO without exposing passwordHash', async () => {
    usersRepository.findById.mockResolvedValue(baseUser);
    const result = await usersService.getById('user-1');

    expect(result.phoneNumber).toBe('+258841234567');
    expect('passwordHash' in result).toBe(false);
  });

  it('throws NotFoundException when user does not exist', async () => {
    usersRepository.findById.mockResolvedValue(null);
    await expect(usersService.getById('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws ConflictException when updating to an email owned by another user', async () => {
    usersRepository.findById.mockResolvedValue(baseUser);
    usersRepository.findByEmail.mockResolvedValue({
      ...baseUser,
      id: 'user-2',
    });

    await expect(
      usersService.updateProfile('user-1', { email: 'taken@example.mz' }),
    ).rejects.toThrow(ConflictException);
  });

  it('updates user role and logs USER_ROLE_UPDATED audit entry', async () => {
    usersRepository.findById.mockResolvedValue(baseUser);
    usersRepository.updateRole.mockResolvedValue({
      ...baseUser,
      role: UserRole.ADMIN,
    });

    const updated = await usersService.updateRole(
      'super-admin-1',
      'user-1',
      UserRole.ADMIN,
    );

    expect(updated.role).toBe(UserRole.ADMIN);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'super-admin-1',
        action: 'USER_ROLE_UPDATED',
        resourceId: 'user-1',
      }),
    );
  });
});
